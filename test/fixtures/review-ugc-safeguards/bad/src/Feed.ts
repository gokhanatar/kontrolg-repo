export async function publish(text: string) {
  return createPost({ text });
}
