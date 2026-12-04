import assert from "node:assert/strict";
import test from "node:test";
import worker from "../cloudflare/worker.js";
import { CV_FORMATS } from "../shared/cv/formats.js";

test("the Worker serves a CV download and accepts a streamed form request", async () => {
  const download = await worker.fetch(new Request("https://sirdavid.site/api/cv-download?format=word"), {});
  assert.equal(download.status, 200);
  assert.match(download.headers.get("Content-Disposition"), /\.docx"$/);
  assert.equal(Buffer.from(await download.arrayBuffer()).subarray(0, 2).toString(), "PK");

  const contact = await worker.fetch(new Request("https://sirdavid.site/api/contact", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ fullName: "An example" }),
  }), {});
  assert.equal(contact.status, 400);
  assert.equal((await contact.json()).error, "Valid email is required.");
});

test("the Worker uses Cloudflare country metadata for the location API", async () => {
  const request = new Request("https://sirdavid.site/api/location");
  Object.defineProperty(request, "cf", { value: { country: "NG" } });

  const response = await worker.fetch(request, {});
  assert.equal(response.status, 200);
  assert.equal((await response.json()).currency, "NGN");
});

test("the email binding receives the contact reply address and CV attachments", async () => {
  const email = "visitor@example.test";
  const configuredFrom = "portfolio@notify.sirdavid.site";
  const messages = [];
  const env = {
    EMAIL_FROM_ADDRESS: configuredFrom,
    EMAIL: {
      async send(message) {
        messages.push(message);
        return { messageId: `message-${messages.length}` };
      },
    },
  };

  function submit(route, payload) {
    return worker.fetch(new Request(`https://sirdavid.site/api/${route}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }), env);
  }

  const contact = await submit("contact", {
    fullName: "Example Visitor",
    email,
    projectType: "Website",
    goals: "Launch a portfolio",
    features: "Project gallery",
    timeline: "Next month",
    budget: "tier2",
  });
  assert.equal(contact.status, 200);
  assert.equal((await contact.json()).requestId, "message-1");
  assert.deepEqual(messages[0].from, { email: configuredFrom, name: "Sirdavid Portfolio" });
  assert.equal(messages[0].replyTo, email);

  for (const [format, signature] of [["pdf", "%PDF-"], ["word", "PK"]]) {
    const cv = await submit("send-cv", { email, format });
    assert.equal(cv.status, 200);
    const sent = messages.at(-1);
    assert.equal(sent.from.email, configuredFrom);
    assert.deepEqual(sent.to, [email]);
    const [attachment] = sent.attachments;
    assert.equal(attachment.filename, CV_FORMATS[format].fileName);
    assert.equal(attachment.type, CV_FORMATS[format].contentType);
    assert.equal(attachment.disposition, "attachment");
    assert.equal(Buffer.from(attachment.content).subarray(0, signature.length).toString(), signature);
  }
});

test("the Worker redirects to the canonical HTTPS URL, serves static assets, and returns API errors as JSON", async () => {
  const redirect = await worker.fetch(new Request("https://www.sirdavid.site/projects?ref=test"), {});
  assert.equal(redirect.status, 301);
  assert.equal(redirect.headers.get("Location"), "https://sirdavid.site/projects?ref=test");

  const secureRedirect = await worker.fetch(new Request("http://sirdavid.site/projects?ref=test"), {});
  assert.equal(secureRedirect.status, 308);
  assert.equal(secureRedirect.headers.get("Location"), "https://sirdavid.site/projects?ref=test");

  const page = await worker.fetch(new Request("https://sirdavid.site/projects"), {
    ASSETS: { fetch: (request) => new Response(new URL(request.url).pathname) },
  });
  assert.equal(await page.text(), "/projects");

  const missing = await worker.fetch(new Request("https://sirdavid.site/api/missing"), {});
  assert.equal(missing.status, 404);
  assert.equal((await missing.json()).ok, false);
});
