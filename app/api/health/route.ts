export async function GET() {
  return new Response(JSON.stringify({ status: "ok", service: "scout-api", timestamp: new Date().toISOString() }), {
    status: 200,
    headers: {
      'Content-Type': 'application/json',
    },
  });
}