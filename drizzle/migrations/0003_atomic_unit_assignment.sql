CREATE FUNCTION public.cp_register_hardware(p_identifier text,p_hash text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE uid uuid;
BEGIN uid:=(select auth.uid()); IF uid IS NULL THEN RAISE EXCEPTION 'Sign in required'; END IF;
IF p_identifier !~ '^[A-Za-z0-9_-]{3,64}$' OR p_hash !~ '^[a-f0-9]{64}$' THEN RAISE EXCEPTION 'Invalid unit configuration'; END IF;
PERFORM pg_advisory_xact_lock(hashtext(uid::text));
IF EXISTS(SELECT 1 FROM public.classroom_sessions WHERE teacher_id=uid AND status='active') THEN RAISE EXCEPTION 'End the class before assigning units'; END IF;
INSERT INTO public.hardware_devices(teacher_id,device_identifier,credential_hash) VALUES(uid,p_identifier,p_hash);
END $$;
REVOKE ALL ON FUNCTION public.cp_register_hardware(text,text) FROM PUBLIC,anon; GRANT EXECUTE ON FUNCTION public.cp_register_hardware(text,text) TO authenticated;