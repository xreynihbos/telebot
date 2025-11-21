addEventListener("fetch", event => {
  event.respondWith(handleRequest(event.request));
});

const HF_URL = "https://router.huggingface.co/v1/chat/completions";
const HF_MODEL = "meta-llama/Llama-3.2-3B-Instruct:novita";

// In-memory chat history per user
let chatHistory = {};

// Secrets (Cloudflare Worker Secret)
const TELEGRAM_TOKEN = TELEGRAM_TOKEN;
const HF_TOKEN = HF_TOKEN;

async function handleRequest(request) {
  const corsHeaders = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
  };

  // Handle CORS preflight
  if (request.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const reqJson = await request.json();
    const chatId = reqJson.message?.chat?.id;
    const text = reqJson.message?.text;

    if (!chatId || !text) return new Response("Invalid Telegram request", { status: 400, headers: corsHeaders });

    if (!chatHistory[chatId]) chatHistory[chatId] = [];
    chatHistory[chatId].push({ role: "user", content: text });

    // Panggil Hugging Face API
    const hfRes = await fetch(HF_URL, {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${HF_TOKEN}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        messages: chatHistory[chatId],
        model: HF_MODEL,
        stream: false
      })
    });

    const hfData = await hfRes.json();
    const reply = hfData.choices?.[0]?.message?.content || "Maaf, saya tidak bisa membalas sekarang.";

    chatHistory[chatId].push({ role: "assistant", content: reply });

    // Kirim balasan ke Telegram
    await fetch(`https://api.telegram.org/bot${TELEGRAM_TOKEN}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chat_id: chatId, text: reply })
    });

    return new Response(JSON.stringify({ status: "ok", reply }), { headers: corsHeaders });

  } catch (e) {
    return new Response(JSON.stringify({ error: e.toString() }), { status: 500, headers: corsHeaders });
  }
}
