// WhatsApp Restaurant Ordering Bot
// Uses Meta WhatsApp Cloud API (free tier)

const express = require("express");
const axios = require("axios");
const app = express();
app.use(express.json());

// ====== CONFIG (fill these in via environment variables on Railway) ======
const VERIFY_TOKEN = process.env.VERIFY_TOKEN || "swat_bot_verify_123"; // any string you choose
const WHATSAPP_TOKEN = process.env.WHATSAPP_TOKEN; // from Meta App dashboard
const PHONE_NUMBER_ID = process.env.PHONE_NUMBER_ID; // from Meta App dashboard
// ===========================================================================

// ---------- RESTAURANT CONFIG (edit per client) ----------
const RESTAURANT = {
  name: "Sardaryab Fish & Karahi",
  hours: "12:00 PM – 11:00 PM",
  address: "Sardaryab Road, Charsadda",
};

const MENU = [
  { name: "Fried Fish (Mahi)", urdu: "تلی مچھلی", price: 450, unit: "per kg", keywords: ["fish", "mahi", "machli"] },
  { name: "Chicken Karahi", urdu: "چکن کڑاہی", price: 1200, unit: "full", keywords: ["chicken", "karahi"] },
  { name: "Mutton Karahi", urdu: "مٹن کڑاہی", price: 2200, unit: "full", keywords: ["mutton"] },
  { name: "Tandoori Roti", urdu: "تندوری روٹی", price: 20, unit: "each", keywords: ["roti", "naan"] },
  { name: "Green Chutney Salad", urdu: "چٹنی سلاد", price: 100, unit: "plate", keywords: ["salad", "chutney"] },
  { name: "Kheer", urdu: "کھیر", price: 150, unit: "bowl", keywords: ["kheer", "dessert"] },
];
// -----------------------------------------------------------

// In-memory cart per user (resets if server restarts — fine for small scale)
const carts = {}; // { phoneNumber: [items] }

function menuText() {
  let text = `📋 *${RESTAURANT.name} — Menu*\n\n`;
  MENU.forEach((m) => {
    text += `• ${m.name} (${m.urdu}) — Rs ${m.price} ${m.unit}\n`;
  });
  text += `\nOrder karne k liye item ka naam likhein, jaise "chicken karahi".`;
  return text;
}

function findItems(text) {
  const t = text.toLowerCase();
  return MENU.filter((m) => m.keywords.some((k) => t.includes(k)) || t.includes(m.name.toLowerCase()));
}

function getReply(from, text) {
  const t = text.toLowerCase().trim();
  carts[from] = carts[from] || [];

  if (/(salam|assalam|hi|hello|asalam)/.test(t)) {
    return `Walaikum Assalam! 🙏 *${RESTAURANT.name}* mein khush aamdeed.\n\n"menu" likhein menu dekhne k liye, ya order/hours/location poochein.`;
  }
  if (/(menu|qeemat|price|rate)/.test(t)) {
    return menuText();
  }
  if (/(hour|time|kab|khulta|band)/.test(t)) {
    return `🕒 Hum khulay hain: ${RESTAURANT.hours}`;
  }
  if (/(address|location|kahan|pata)/.test(t)) {
    return `📍 Location: ${RESTAURANT.address}\nDelivery available within 5km.`;
  }
  if (/(order|chahiye|de do|mil sake|bhej|want|add)/.test(t)) {
    const found = findItems(t);
    if (found.length) {
      carts[from].push(...found);
      const names = found.map((f) => f.name).join(", ");
      return `✅ ${names} order mein add ho gaya.\nKuch aur chahiye? "bas" ya "checkout" likh k order confirm karein.`;
    }
    return `Maaf kijiye, samajh nahi aaya. "menu" likh k dekh lein options.`;
  }
  if (/(bas|checkout|confirm|order kar do|done)/.test(t)) {
    const cart = carts[from];
    if (!cart || cart.length === 0) return `Aap ka cart khali hai — pehle kuch order karein. "menu" likhein dekhne k liye.`;
    const total = cart.reduce((s, i) => s + i.price, 0);
    const items = cart.map((i) => i.name).join(", ");
    carts[from] = [];
    return `🎉 *Order Confirm!*\nItems: ${items}\nTotal: Rs ${total}\n\n~25 minute mein ready hoga.\nShukriya, *${RESTAURANT.name}* ki taraf se! 🙏`;
  }
  if (/(cart|order summary)/.test(t)) {
    const cart = carts[from];
    if (!cart || cart.length === 0) return "Aap ka cart khali hai.";
    const total = cart.reduce((s, i) => s + i.price, 0);
    return `Aap ka order: ${cart.map((i) => i.name).join(", ")}\nTotal: Rs ${total}`;
  }

  return `Main aap ki madad kar sakta hun: "menu", order dena, ya "hours"/"location" poochein. Kya chahiye?`;
}

// ---------- Homepage ----------
app.get("/", (req, res) => {
  res.send(`<h2>Restaurant Order Bot is running ✅</h2><p>WhatsApp ordering assistant by Hammas Shah, Swat.</p>`);
});

// ---------- Privacy Policy (required by Meta to publish) ----------
app.get("/privacy", (req, res) => {
  res.send(`
    <html><body style="font-family:sans-serif;max-width:600px;margin:40px auto;padding:20px">
    <h1>Privacy Policy</h1>
    <p><strong>Restaurant Order Bot</strong> — Last updated: June 2026</p>
    <h2>What we collect</h2>
    <p>When you message our WhatsApp bot, we receive your WhatsApp phone number and the messages you send. This is used only to process your order and reply to you.</p>
    <h2>How we use your data</h2>
    <p>Your phone number and messages are used solely to respond to your queries and take your food order. We do not sell, share, or store your data beyond the current conversation.</p>
    <h2>Third parties</h2>
    <p>This service uses Meta's WhatsApp Business API to deliver messages. Meta's own privacy policy applies to message delivery.</p>
    <h2>Contact</h2>
    <p>For any privacy concerns, contact us on WhatsApp or email.</p>
    </body></html>
  `);
});

// ---------- Webhook verification (required by Meta) ----------
app.get("/webhook", (req, res) => {
  const mode = req.query["hub.mode"];
  const token = req.query["hub.verify_token"];
  const challenge = req.query["hub.challenge"];

  if (mode === "subscribe" && token === VERIFY_TOKEN) {
    console.log("Webhook verified");
    res.status(200).send(challenge);
  } else {
    res.sendStatus(403);
  }
});

// ---------- Incoming messages ----------
app.post("/webhook", async (req, res) => {
  try {
    const entry = req.body.entry?.[0];
    const change = entry?.changes?.[0];
    const message = change?.value?.messages?.[0];

    if (message && message.type === "text") {
      const from = message.from; // sender's phone number
      const text = message.text.body;
      const reply = getReply(from, text);
      await sendMessage(from, reply);
    }

    res.sendStatus(200);
  } catch (err) {
    console.error("Error handling webhook:", err.message);
    res.sendStatus(200); // always 200 so Meta doesn't retry forever
  }
});

// ---------- Send message via WhatsApp Cloud API ----------
async function sendMessage(to, body) {
  if (!WHATSAPP_TOKEN || !PHONE_NUMBER_ID) {
    console.log(`[DRY RUN] Would send to ${to}: ${body}`);
    return;
  }
  try {
    await axios.post(
      `https://graph.facebook.com/v19.0/${PHONE_NUMBER_ID}/messages`,
      {
        messaging_product: "whatsapp",
        to,
        text: { body },
      },
      {
        headers: {
          Authorization: `Bearer ${WHATSAPP_TOKEN}`,
          "Content-Type": "application/json",
        },
      }
    );
  } catch (err) {
    console.error("Send error:", err.response?.data || err.message);
  }
}

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Bot running on port ${PORT}`));
