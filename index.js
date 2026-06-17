const express = require("express");
const axios = require("axios");
const app = express();
app.use(express.json());

// ====== ULTRAMSG CONFIG ======
const ULTRAMSG_INSTANCE = process.env.ULTRAMSG_INSTANCE || "instance181079";
const ULTRAMSG_TOKEN = process.env.ULTRAMSG_TOKEN || "4basyjakn9cr90d3";
// =============================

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
  { name: "Chutney Salad", urdu: "چٹنی سلاد", price: 100, unit: "plate", keywords: ["salad", "chutney"] },
  { name: "Kheer", urdu: "کھیر", price: 150, unit: "bowl", keywords: ["kheer", "dessert"] },
];

const carts = {};

function menuText() {
  let text = `📋 *${RESTAURANT.name} — Menu*\n\n`;
  MENU.forEach((m) => {
    text += `• ${m.name} (${m.urdu}) — Rs ${m.price} ${m.unit}\n`;
  });
  text += `\nOrder k liye item ka naam likhein.`;
  return text;
}

function findItems(text) {
  const t = text.toLowerCase();
  return MENU.filter((m) => m.keywords.some((k) => t.includes(k)));
}

function getReply(from, text) {
  const t = text.toLowerCase().trim();
  carts[from] = carts[from] || [];

  if (/(salam|assalam|hi|hello|asalam)/.test(t)) {
    return `Walaikum Assalam! 🙏 *${RESTAURANT.name}* mein khush aamdeed.\n\n"menu" likhein options dekhne k liye.`;
  }
  if (/(menu|qeemat|price|rate)/.test(t)) return menuText();
  if (/(hour|time|kab|khulta|band)/.test(t)) return `🕒 Hum khulay hain: ${RESTAURANT.hours}`;
  if (/(address|location|kahan|pata)/.test(t)) return `📍 ${RESTAURANT.address}\nDelivery within 5km.`;
  if (/(order|chahiye|de do|want|add)/.test(t)) {
    const found = findItems(t);
    if (found.length) {
      carts[from].push(...found);
      return `✅ ${found.map((f) => f.name).join(", ")} add ho gaya!\nKuch aur? "checkout" likh k confirm karein.`;
    }
    return `Maaf kijiye, samajh nahi aaya. "menu" likh k options dekhein.`;
  }
  if (/(checkout|bas|confirm|done)/.test(t)) {
    if (!carts[from].length) return `Cart khali hai. Pehle order karein.`;
    const total = carts[from].reduce((s, i) => s + i.price, 0);
    const items = carts[from].map((i) => i.name).join(", ");
    carts[from] = [];
    return `🎉 *Order Confirm!*\nItems: ${items}\nTotal: Rs ${total}\n~25 min mein ready!\nShukriya! 🙏`;
  }
  return `"menu", order, "hours", ya "location" — kya chahiye?`;
}

async function sendMessage(to, body) {
  try {
    await axios.post(
      `https://api.ultramsg.com/${ULTRAMSG_INSTANCE}/messages/chat`,
      { token: ULTRAMSG_TOKEN, to, body },
      { headers: { "Content-Type": "application/json" } }
    );
    console.log(`Sent to ${to}: ${body.substring(0, 50)}`);
  } catch (err) {
    console.error("Send error:", err.response?.data || err.message);
  }
}

// UltraMsg webhook
app.post("/webhook", async (req, res) => {
  try {
    const data = req.body;
    console.log("Incoming:", JSON.stringify(data).substring(0, 200));

    const msg = data.data;
    if (!msg || data.event_type !== "message_received") return res.sendStatus(200);
    if (msg.fromMe) return res.sendStatus(200); // ignore own messages

    const from = msg.from;
    const text = msg.body;

    if (!text || !from) return res.sendStatus(200);

    const reply = getReply(from, text);
    await sendMessage(from, reply);
    res.sendStatus(200);
  } catch (err) {
    console.error("Webhook error:", err.message);
    res.sendStatus(200);
  }
});

app.get("/", (req, res) => res.send("Restaurant Order Bot is running ✅"));
app.get("/privacy", (req, res) => res.send(`
  <html><body style="font-family:sans-serif;max-width:600px;margin:40px auto">
  <h1>Privacy Policy</h1>
  <p>Restaurant Order Bot collects only your WhatsApp number and messages to process orders. Data is not shared or sold.</p>
  </body></html>
`));

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Bot running on port ${PORT}`));
