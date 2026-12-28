// Supabase Edge Function: OM MURUGA TRAVELS WhatsApp booking alert
// Deploy as: om-muruga-whatsapp-alert
// Required Supabase secrets (never put these in customer HTML or GitHub):
// WHATSAPP_ACCESS_TOKEN, WHATSAPP_PHONE_NUMBER_ID, WHATSAPP_TEMPLATE_NAME,
// WHATSAPP_ALERT_TO (default: 919159703458), WHATSAPP_GRAPH_API_VERSION (default: v23.0),
// WEBHOOK_SECRET
//
// Configure a Supabase Database Webhook for INSERT on public.bookings.
// Send the webhook to this Edge Function with header:
// x-webhook-secret: <same value as WEBHOOK_SECRET>
// The WhatsApp template must be approved by Meta and have 11 BODY parameters
// in this order: booking ID, customer name, customer phone, pickup, drop,
// service, vehicle, date, time, passengers, estimated fare.

import { serve } from "https://deno.land/std@0.224.0/http/server.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-webhook-secret",
};

function asText(value: unknown, fallback = "Not provided"): string {
  if (value === null || value === undefined || value === "") return fallback;
  return String(value);
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") {
    return new Response(JSON.stringify({ error: "POST required" }), {
      status: 405, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  const expectedSecret = Deno.env.get("WEBHOOK_SECRET");
  if (!expectedSecret || req.headers.get("x-webhook-secret") !== expectedSecret) {
    return new Response(JSON.stringify({ error: "Unauthorized webhook" }), {
      status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  const token = Deno.env.get("WHATSAPP_ACCESS_TOKEN");
  const phoneNumberId = Deno.env.get("WHATSAPP_PHONE_NUMBER_ID");
  const templateName = Deno.env.get("WHATSAPP_TEMPLATE_NAME");
  const recipient = Deno.env.get("WHATSAPP_ALERT_TO") || "919159703458";
  const graphVersion = Deno.env.get("WHATSAPP_GRAPH_API_VERSION") || "v23.0";

  if (!token || !phoneNumberId || !templateName) {
    return new Response(JSON.stringify({
      error: "Missing WhatsApp configuration",
      required: ["WHATSAPP_ACCESS_TOKEN", "WHATSAPP_PHONE_NUMBER_ID", "WHATSAPP_TEMPLATE_NAME"],
    }), { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } });
  }

  let payload: Record<string, unknown>;
  try {
    payload = await req.json();
  } catch {
    return new Response(JSON.stringify({ error: "Invalid JSON payload" }), {
      status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  // Supabase Database Webhook shape: { type, table, record, old_record }
  const record = (payload.record && typeof payload.record === "object"
    ? payload.record
    : payload) as Record<string, unknown>;

  const fields = [
    asText(record.booking_id ?? record.id),
    asText(record.customer_name),
    asText(record.customer_phone ?? record.phone),
    asText(record.pickup_location),
    asText(record.drop_location),
    asText(record.service),
    asText(record.vehicle),
    asText(record.booking_date),
    asText(record.booking_time),
    asText(record.passengers),
    asText(record.estimated_fare),
  ];

  const response = await fetch(
    `https://graph.facebook.com/${graphVersion}/${phoneNumberId}/messages`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        messaging_product: "whatsapp",
        recipient_type: "individual",
        to: recipient,
        type: "template",
        template: {
          name: templateName,
          language: { code: "en" },
          components: [{
            type: "body",
            parameters: fields.map((text) => ({ type: "text", text })),
          }],
        },
      }),
    },
  );

  const result = await response.json().catch(() => ({}));
  if (!response.ok) {
    return new Response(JSON.stringify({ error: "WhatsApp API rejected the message", details: result }), {
      status: 502, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  return new Response(JSON.stringify({ success: true, whatsapp: result }), {
    status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
});
