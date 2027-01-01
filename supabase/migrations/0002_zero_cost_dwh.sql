-- Zero-Cost Serverless DWH (DuckDB + dbt-duckdb + Parquet) private artifact store
-- and Dual-Run Provider Switcher RPCs.
-- All tables live inside `app_auth` (not exposed via PostgREST).
-- All RPCs are SECURITY DEFINER with search_path = '' and strictly gated by
-- app_auth.check_internal_secret(p_secret).

CREATE TABLE IF NOT EXISTS app_auth.dwh_artifacts (
  key text PRIMARY KEY,
  version_sha text NOT NULL,
  content_type text NOT NULL,
  byte_size integer NOT NULL DEFAULT 0,
  chunk_count integer NOT NULL DEFAULT 0,
  payload_json jsonb,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS app_auth.dwh_blob_chunks (
  artifact_key text NOT NULL,
  version_sha text NOT NULL,
  chunk_index integer NOT NULL,
  data_b64 text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (artifact_key, version_sha, chunk_index)
);

REVOKE ALL ON TABLE app_auth.dwh_artifacts FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE app_auth.dwh_blob_chunks FROM PUBLIC, anon, authenticated;

-- 1. Switch active DWH provider between 'gcp' and 'zero_cost'
CREATE OR REPLACE FUNCTION public.admin_set_dwh_provider(
  p_secret text,
  p_provider text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_provider text;
  v_next jsonb;
BEGIN
  IF NOT app_auth.check_internal_secret(p_secret) THEN
    RAISE EXCEPTION 'Forbidden' USING ERRCODE = '42501';
  END IF;

  v_provider := lower(trim(coalesce(p_provider, '')));
  IF v_provider NOT IN ('gcp', 'zero_cost') THEN
    RAISE EXCEPTION 'Invalid dwh_provider: must be gcp or zero_cost' USING ERRCODE = '22023';
  END IF;

  INSERT INTO app_auth.admin_settings (key, value, updated_at)
  VALUES (
    'gcp_pipeline',
    jsonb_build_object(
      'enabled', true,
      'auto_cutoff_date', '2027-01-26',
      'dwh_provider', v_provider,
      'provider_updated_at', now()
    ),
    now()
  )
  ON CONFLICT (key) DO UPDATE
  SET value = COALESCE(app_auth.admin_settings.value, '{}'::jsonb) || jsonb_build_object(
        'dwh_provider', v_provider,
        'provider_updated_at', now()
      ),
      updated_at = now()
  RETURNING value INTO v_next;

  INSERT INTO public.audit_logs (actor_id, actor_email, action, target_type, target_id, metadata)
  VALUES (
    NULL,
    'admin@studyhub.studio',
    'dwh.provider_switched',
    'dwh_pipeline',
    v_provider,
    jsonb_build_object('dwh_provider', v_provider)
  );

  RETURN v_next;
END;
$function$;

-- 2. Record Zero-Cost DuckDB/dbt sync metadata
CREATE OR REPLACE FUNCTION public.admin_record_zero_cost_sync(
  p_secret text,
  p_status text,
  p_rows integer,
  p_details jsonb DEFAULT '{}'::jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_next jsonb;
BEGIN
  IF NOT app_auth.check_internal_secret(p_secret) THEN
    RAISE EXCEPTION 'Forbidden' USING ERRCODE = '42501';
  END IF;

  INSERT INTO app_auth.admin_settings (key, value, updated_at)
  VALUES (
    'gcp_pipeline',
    jsonb_build_object(
      'enabled', true,
      'auto_cutoff_date', '2027-01-26',
      'dwh_provider', 'gcp',
      'zero_cost_last_sync_at', now(),
      'zero_cost_last_sync_status', lower(trim(coalesce(p_status, 'unknown'))),
      'zero_cost_last_sync_rows', GREATEST(0, coalesce(p_rows, 0)),
      'zero_cost_details', coalesce(p_details, '{}'::jsonb)
    ),
    now()
  )
  ON CONFLICT (key) DO UPDATE
  SET value = COALESCE(app_auth.admin_settings.value, '{}'::jsonb) || jsonb_build_object(
        'zero_cost_last_sync_at', now(),
        'zero_cost_last_sync_status', lower(trim(coalesce(p_status, 'unknown'))),
        'zero_cost_last_sync_rows', GREATEST(0, coalesce(p_rows, 0)),
        'zero_cost_details', coalesce(p_details, '{}'::jsonb)
      ),
      updated_at = now()
  RETURNING value INTO v_next;

  RETURN v_next;
END;
$function$;

-- 3. Upsert a JSON artifact (dashboard_snapshot, sql_schema, dbt_lineage)
CREATE OR REPLACE FUNCTION public.admin_dwh_put_json(
  p_secret text,
  p_key text,
  p_version_sha text,
  p_payload jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_size integer;
BEGIN
  IF NOT app_auth.check_internal_secret(p_secret) THEN
    RAISE EXCEPTION 'Forbidden' USING ERRCODE = '42501';
  END IF;
  IF p_key IS NULL OR trim(p_key) = '' THEN
    RAISE EXCEPTION 'Artifact key required' USING ERRCODE = '22023';
  END IF;

  v_size := octet_length(coalesce(p_payload::text, '{}'));

  INSERT INTO app_auth.dwh_artifacts (
    key, version_sha, content_type, byte_size, chunk_count, payload_json, updated_at
  )
  VALUES (
    trim(p_key), coalesce(p_version_sha, ''), 'application/json', v_size, 0, p_payload, now()
  )
  ON CONFLICT (key) DO UPDATE
  SET version_sha = EXCLUDED.version_sha,
      content_type = EXCLUDED.content_type,
      byte_size = EXCLUDED.byte_size,
      chunk_count = 0,
      payload_json = EXCLUDED.payload_json,
      updated_at = now();

  RETURN jsonb_build_object(
    'ok', true,
    'key', trim(p_key),
    'version_sha', coalesce(p_version_sha, ''),
    'byte_size', v_size
  );
END;
$function$;

-- 4. Read a JSON artifact
CREATE OR REPLACE FUNCTION public.admin_dwh_get_json(
  p_secret text,
  p_key text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_row app_auth.dwh_artifacts%ROWTYPE;
BEGIN
  IF NOT app_auth.check_internal_secret(p_secret) THEN
    RAISE EXCEPTION 'Forbidden' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_row
  FROM app_auth.dwh_artifacts
  WHERE key = trim(p_key);

  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  RETURN jsonb_build_object(
    'key', v_row.key,
    'version_sha', v_row.version_sha,
    'byte_size', v_row.byte_size,
    'updated_at', v_row.updated_at,
    'payload_json', v_row.payload_json
  );
END;
$function$;

-- 5. Upload one base64 chunk of a binary blob (duckdb.gz or archive parquet)
CREATE OR REPLACE FUNCTION public.admin_dwh_put_blob_chunk(
  p_secret text,
  p_key text,
  p_version_sha text,
  p_chunk_index integer,
  p_data_b64 text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
BEGIN
  IF NOT app_auth.check_internal_secret(p_secret) THEN
    RAISE EXCEPTION 'Forbidden' USING ERRCODE = '42501';
  END IF;
  IF p_key IS NULL OR trim(p_key) = '' OR p_version_sha IS NULL OR trim(p_version_sha) = '' THEN
    RAISE EXCEPTION 'key and version_sha are required' USING ERRCODE = '22023';
  END IF;
  IF p_chunk_index IS NULL OR p_chunk_index < 0 THEN
    RAISE EXCEPTION 'chunk_index must be >= 0' USING ERRCODE = '22023';
  END IF;

  INSERT INTO app_auth.dwh_blob_chunks (artifact_key, version_sha, chunk_index, data_b64, created_at)
  VALUES (trim(p_key), trim(p_version_sha), p_chunk_index, coalesce(p_data_b64, ''), now())
  ON CONFLICT (artifact_key, version_sha, chunk_index) DO UPDATE
  SET data_b64 = EXCLUDED.data_b64,
      created_at = now();

  RETURN jsonb_build_object(
    'ok', true,
    'key', trim(p_key),
    'version_sha', trim(p_version_sha),
    'chunk_index', p_chunk_index,
    'b64_len', length(coalesce(p_data_b64, ''))
  );
END;
$function$;

-- 6. Atomically commit uploaded chunks and delete stale versions
CREATE OR REPLACE FUNCTION public.admin_dwh_commit_blob(
  p_secret text,
  p_key text,
  p_version_sha text,
  p_content_type text,
  p_byte_size integer,
  p_chunk_count integer
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_present integer;
BEGIN
  IF NOT app_auth.check_internal_secret(p_secret) THEN
    RAISE EXCEPTION 'Forbidden' USING ERRCODE = '42501';
  END IF;

  SELECT COUNT(*) INTO v_present
  FROM app_auth.dwh_blob_chunks
  WHERE artifact_key = trim(p_key) AND version_sha = trim(p_version_sha);

  IF v_present <> p_chunk_count THEN
    RAISE EXCEPTION 'Chunk count mismatch: expected %, found %', p_chunk_count, v_present
      USING ERRCODE = '22023';
  END IF;

  INSERT INTO app_auth.dwh_artifacts (
    key, version_sha, content_type, byte_size, chunk_count, payload_json, updated_at
  )
  VALUES (
    trim(p_key),
    trim(p_version_sha),
    coalesce(nullif(trim(p_content_type), ''), 'application/octet-stream'),
    GREATEST(0, coalesce(p_byte_size, 0)),
    p_chunk_count,
    NULL,
    now()
  )
  ON CONFLICT (key) DO UPDATE
  SET version_sha = EXCLUDED.version_sha,
      content_type = EXCLUDED.content_type,
      byte_size = EXCLUDED.byte_size,
      chunk_count = EXCLUDED.chunk_count,
      payload_json = NULL,
      updated_at = now();

  DELETE FROM app_auth.dwh_blob_chunks
  WHERE artifact_key = trim(p_key) AND version_sha <> trim(p_version_sha);

  RETURN jsonb_build_object(
    'ok', true,
    'key', trim(p_key),
    'version_sha', trim(p_version_sha),
    'byte_size', GREATEST(0, coalesce(p_byte_size, 0)),
    'chunk_count', p_chunk_count
  );
END;
$function$;

-- 7. Get artifact metadata without downloading payload/chunks
CREATE OR REPLACE FUNCTION public.admin_dwh_get_meta(
  p_secret text,
  p_key text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_row app_auth.dwh_artifacts%ROWTYPE;
BEGIN
  IF NOT app_auth.check_internal_secret(p_secret) THEN
    RAISE EXCEPTION 'Forbidden' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_row
  FROM app_auth.dwh_artifacts
  WHERE key = trim(p_key);

  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  RETURN jsonb_build_object(
    'key', v_row.key,
    'version_sha', v_row.version_sha,
    'content_type', v_row.content_type,
    'byte_size', v_row.byte_size,
    'chunk_count', v_row.chunk_count,
    'updated_at', v_row.updated_at
  );
END;
$function$;

-- 8. Download one base64 chunk of a committed binary artifact
CREATE OR REPLACE FUNCTION public.admin_dwh_get_blob_chunk(
  p_secret text,
  p_key text,
  p_version_sha text,
  p_chunk_index integer
)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_data text;
BEGIN
  IF NOT app_auth.check_internal_secret(p_secret) THEN
    RAISE EXCEPTION 'Forbidden' USING ERRCODE = '42501';
  END IF;

  SELECT data_b64 INTO v_data
  FROM app_auth.dwh_blob_chunks
  WHERE artifact_key = trim(p_key)
    AND version_sha = trim(p_version_sha)
    AND chunk_index = p_chunk_index;

  RETURN v_data;
END;
$function$;
