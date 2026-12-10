ALTER POLICY chat_images_read ON storage.objects TO authenticated USING (
  bucket_id = 'chat-images'
  AND (SELECT auth.uid()) IS NOT NULL
  AND (
    owner_id = (SELECT auth.uid()::text)
    OR (
      EXISTS (SELECT 1 FROM public.profiles viewer WHERE viewer.id = (SELECT auth.uid()))
      AND EXISTS (
        SELECT 1 FROM public.messages m
        WHERE m.image_path = storage.objects.name
          AND m.user_id::text = storage.objects.owner_id
          AND m.user_id::text = (storage.foldername(storage.objects.name))[1]
      )
    )
  )
);