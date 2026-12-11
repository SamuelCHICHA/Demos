import { getStorage, IMAGE_KEY } from "@/lib/storage";

/**
 * An uploaded image. They are only stored after being scanned and
 * re-encoded, and never change, so browsers can keep them.
 */
export async function GET(
  _request: Request,
  { params }: RouteContext<"/api/images/[key]">,
) {
  const { key } = await params;
  if (!IMAGE_KEY.test(key)) return new Response("Not found", { status: 404 });
  const bytes = await getStorage().get(key);
  if (!bytes) return new Response("Not found", { status: 404 });
  return new Response(Buffer.from(bytes), {
    headers: {
      "Content-Type": "image/webp",
      "Cache-Control": "public, max-age=31536000, immutable",
      "Content-Security-Policy": "default-src 'none'",
    },
  });
}
