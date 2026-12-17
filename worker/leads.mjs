// This module runs on Cloudflare only. Never put either secret in the Pages build.
import "../docs/validation.js";

const origin = "https://sachenkolabs.tech";
const maxBody = 4096;
const languages = { en: "English", uk: "Українська", ru: "Русский" };
const headers = {
  "Cache-Control": "no-store",
  "Access-Control-Allow-Origin": origin,
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
  "Access-Control-Max-Age": "600",
  "X-Content-Type-Options": "nosniff",
  "Vary": "Origin"
};
const fail = status => Response.json({delivered:false}, {status, headers});

async function readLead(request) {
  const reader = request.body?.getReader();
  if (!reader) throw new SyntaxError();
  const decoder = new TextDecoder("utf-8", {fatal:true});
  let size = 0, text = "";
  for (;;) {
    const {done,value} = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > maxBody) {
      await reader.cancel();
      throw new RangeError();
    }
    text += decoder.decode(value, {stream:true});
  }
  return JSON.parse(text + decoder.decode());
}

export async function handle(request, env, transport = fetch) {
  const path = new URL(request.url).pathname;
  const ready = Boolean(env.BOT_TOKEN && env.ID_CHAT && env.LEAD_LIMITER);
  if (path === "/health" && request.method === "GET") {
    return Response.json({service:"sorbium-leads", ready}, {headers:{"Cache-Control":"no-store"}});
  }
  if (path !== "/api/requests") return fail(404);
  if (request.headers.get("Origin") !== origin) return fail(403);
  if (request.method === "OPTIONS") return new Response(null,{status:204,headers});
  if (request.method !== "POST") return fail(405);
  if (!ready) return fail(503);
  if (!/^application\/json(?:\s*;|$)/i.test(request.headers.get("Content-Type") || "")) return fail(415);
  if (Number(request.headers.get("Content-Length")) > maxBody) return fail(413);

  // Use Cloudflare's connection address only as a rate limit key.
  try {
    const key = request.headers.get("CF-Connecting-IP") || "unknown";
    if (!(await env.LEAD_LIMITER.limit({key})).success) return fail(429);
  } catch {
    return fail(503);
  }
  let lead;
  try { lead = await readLead(request); }
  catch (error) { return fail(error instanceof RangeError ? 413 : 400); }
  if (!lead || typeof lead !== "object" || Array.isArray(lead) || lead.website ||
      typeof lead.lang !== "string" || !Object.hasOwn(languages,lead.lang) ||
      typeof lead.name !== "string" || typeof lead.contact !== "string") return fail(400);
  const name = lead.name.trim(), contact = lead.contact.trim();
  if (/[\u0000-\u001f\u007f-\u009f\u2028\u2029\u202a-\u202e\u2066-\u2069]/u.test(lead.name + lead.contact) ||
      Object.keys(globalThis.checkRequest({name,contact})).length) return fail(400);

  const text = ["Sorbium · Заявка на ранний доступ", "",
    "Имя — " + name,
    (contact.startsWith("@") ? "Telegram" : "Email") + " — " + contact,
    "Язык — " + languages[lead.lang],
    "Время (UTC) — " + new Date().toISOString().slice(0,19).replace("T"," ")
  ].join("\n");
  try {
    // Wait for Bot API confirmation. A timeout may mean a delivered message,
    // so never retry the POST automatically or return an assumed success.
    // This Workers compatibility date rejects redirect:"error" before sending.
    // Do not follow redirects. The status check below rejects 3xx responses.
    const result = await transport("https://api.telegram.org/bot" + env.BOT_TOKEN + "/sendMessage", {
      method:"POST", redirect:"manual", signal:AbortSignal.timeout(8000),
      headers:{"Content-Type":"application/json"},
      body: JSON.stringify({chat_id:String(env.ID_CHAT),text,link_preview_options:{is_disabled:true}})
    });
    if (!result.ok) return fail(result.status === 429 ? 429 : 502);
    const message = await result.json();
    if (message.ok !== true || !Number.isInteger(message.result?.message_id)) return fail(502);
    return Response.json({delivered:true}, {headers});
  } catch {
    // Avoid logging Telegram URLs, bot replies or personal information.
    return fail(502);
  }
}

export default { fetch(request,env) { return handle(request,env); } };
