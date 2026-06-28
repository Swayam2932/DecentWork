import crypto from 'crypto';
import path from 'path';
import fs from 'fs';

// In production, use AWS S3. In development, use local file storage.
const isDev = process.env.NODE_ENV !== 'production';

export async function generatePresignedPost(taskId: number, fileName: string) {
  const uuid = crypto.randomUUID();
  const key = `tasks/${taskId}/options/${uuid}-${fileName}`;

  if (isDev) {
    // Local file storage fallback for development
    const uploadDir = path.join(process.cwd(), 'uploads', 'tasks', String(taskId), 'options');
    fs.mkdirSync(uploadDir, { recursive: true });

    return {
      uploadUrl: `http://localhost:${process.env.PORT || 8080}/uploads/${key}`,
      fields: {},
      cdnUrl: `http://localhost:${process.env.PORT || 8080}/uploads/${key}`,
      s3Key: key,
      localPath: path.join(uploadDir, `${uuid}-${fileName}`),
    };
  }

  // Production: AWS S3 presigned POST
  try {
    const { S3Client } = await import('@aws-sdk/client-s3');
    const { createPresignedPost } = await import('@aws-sdk/s3-presigned-post');

    const s3 = new S3Client({
      region: process.env.AWS_REGION!,
      credentials: {
        accessKeyId: process.env.AWS_ACCESS_KEY_ID!,
        secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY!,
      },
    });

    const { url, fields } = await createPresignedPost(s3, {
      Bucket: process.env.S3_BUCKET!,
      Key: key,
      Conditions: [['content-length-range', 0, 5 * 1024 * 1024]],
      Expires: 60,
    });

    return {
      uploadUrl: url,
      fields,
      cdnUrl: `https://${process.env.CLOUDFRONT_DOMAIN}/${key}`,
      s3Key: key,
    };
  } catch (err) {
    console.error('S3 presigned post error:', err);
    throw new Error('Failed to generate upload URL');
  }
}
