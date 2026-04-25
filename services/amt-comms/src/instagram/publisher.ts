export interface ReplyInput {
  commentId: string;
  replyText: string;
  accessToken: string;
}

export interface ReplyOutput {
  published: boolean;
  replyId?: string;
}

const IG_GRAPH_BASE = "https://graph.instagram.com/v25.0";

export async function replyToComment(input: ReplyInput): Promise<ReplyOutput> {
  try {
    const url = `${IG_GRAPH_BASE}/${input.commentId}/replies?message=${encodeURIComponent(input.replyText)}&access_token=${input.accessToken}`;
    const res = await fetch(url, {
      method: "POST",
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) {
      const body = await res.text();
      console.error(`[publisher] IG API error ${res.status}: ${body}`);
      return { published: false };
    }
    const data = await res.json() as { id: string };
    return { published: true, replyId: data.id };
  } catch (error) {
    console.error(`[publisher] Error: ${error}`);
    return { published: false };
  }
}
