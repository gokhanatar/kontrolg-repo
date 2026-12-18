export async function publish(text: string) {
  return createPost({ text: filterText(text) });
}
export const reportUser = (id: string) => id;
export const blockUser = (id: string) => id;
export const contact = "mailto:help@example.test";
export const termsOfUse = "/terms";
export const moderation = true;
