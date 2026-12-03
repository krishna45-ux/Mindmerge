ALTER FUNCTION public.protect_profile_sensitive_fields() SET search_path = public;

REVOKE ALL ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.award_note_upload_coins() FROM PUBLIC, anon, authenticated;

REVOKE ALL ON FUNCTION public.complete_oauth_onboarding(TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.complete_oauth_onboarding(TEXT) TO authenticated;

REVOKE ALL ON FUNCTION public.submit_note_rating(UUID, INTEGER) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.submit_note_rating(UUID, INTEGER) TO authenticated;

REVOKE ALL ON FUNCTION public.submit_quiz_attempt(UUID, INTEGER, INTEGER) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.submit_quiz_attempt(UUID, INTEGER, INTEGER) TO authenticated;
