import contact from "../api/contact.js";
import cvDownload from "../api/cv-download.js";
import location from "../api/location.js";
import sendCv from "../api/send-cv.js";
import { SITE_URL } from "../shared/seo.js";

const apiRoutes = new Map([
  ["/api/contact", contact],
  ["/api/cv-download", cvDownload],
  ["/api/location", location],
  ["/api/send-cv", sendCv],
]);
const canonicalHost = new URL(SITE_URL).hostname;

async function sendEmail(binding, message) {
  try {
    const { messageId } = await binding.send(message);
    return { ok: true, id: messageId };
  } catch (error) {
    console.error("Cloudflare Email Sending failed", error?.code ?? "unknown");
    return { ok: false, error: "Email delivery is temporarily unavailable." };
  }
}

async function callApi(handler, request, env) {
  const incoming = request.headers;
  // Cloudflare supplies the client IP and country. Discard alternate forwarding
  // headers before passing the request to handlers shared with Vercel.
  const req = {
    method: request.method,
    url: request.url,
    headers: {
      ...(request.cf?.country && { "cf-ipcountry": request.cf.country }),
    },
    socket: { remoteAddress: incoming.get("cf-connecting-ip") },
    async *[Symbol.asyncIterator]() {
      if (request.body) yield* request.body;
    },
  };

  let status = 200;
  let result;
  const headers = new Headers({ "X-Content-Type-Options": "nosniff", "Cache-Control": "no-store" });
  const res = {
    setHeader(name, value) {
      headers.set(name, value);
    },
    status(value) {
      status = value;
      return this;
    },
    json(data) {
      headers.set("Content-Type", "application/json; charset=utf-8");
      this.end(JSON.stringify(data));
    },
    end(body) {
      result = new Response(body, { status, headers });
      return result;
    },
  };

  await handler(req, res, {
    fromEmail: env.EMAIL_FROM_ADDRESS ?? "",
    send: env.EMAIL && ((message) => sendEmail(env.EMAIL, message)),
  });
  return result ?? Response.json({ ok: false, error: "The request could not be completed." }, { status: 500 });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const isWww = url.hostname === `www.${canonicalHost}`;
    const isInsecureCanonical = url.hostname === canonicalHost && url.protocol === "http:";
    if (isWww || isInsecureCanonical) {
      const target = new URL(SITE_URL);
      target.pathname = url.pathname;
      target.search = url.search;
      return Response.redirect(target, isWww ? 301 : 308);
    }

    const pathname = url.pathname.replace(/\/$/, "");
    const handler = apiRoutes.get(pathname);
    if (handler) return callApi(handler, request, env);
    if (pathname === "/api" || pathname.startsWith("/api/")) {
      return Response.json({ ok: false, error: "API route not found." }, { status: 404 });
    }

    return env.ASSETS.fetch(request);
  },
};
