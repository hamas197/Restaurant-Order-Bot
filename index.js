const express = require("express");
const axios = require("axios");
const fs = require("fs");
const path = require("path");

const app = express();
app.use(express.json());

// ====== ULTRAMSG CONFIG ======
const ULTRAMSG_INSTANCE = process.env.ULTRAMSG_INSTANCE || "instance181079";
const ULTRAMSG_TOKEN = process.env.ULTRAMSG_TOKEN || "4basyjakn9cr90d3";
// =============================

const RESTAURANT = {
  name: "Swat Fast Food",
  hours: "11:00 AM – 11:00 PM",
  address: "Main Bazaar, Mingora, Swat",
  googleMaps: "https://maps.google.com/?q=Mingora+Swat+Pakistan",
  phone: "+92 300 0000000",
};

const MENU = [
  // Burgers
  { name: "Zinger Burger", urdu: "زنگر برگر", price: 350, category: "🍔 Burgers", keywords: ["zinger", "burger"] },
  { name: "Chicken Burger", urdu: "چکن برگر", price: 280, category: "🍔 Burgers", keywords: ["chicken burger"] },
  { name: "Double Patty Burger", urdu: "ڈبل پیٹی برگر", price: 420, category: "🍔 Burgers", keywords: ["double", "patty"] },
  // Rolls
  { name: "Chicken Roll", urdu: "چکن رول", price: 220, category: "🌯 Rolls", keywords: ["roll", "chicken roll"] },
  { name: "Seekh Roll", urdu: "سیخ رول", price: 250, category: "🌯 Rolls", keywords: ["seekh"] },
  // Sides
  { name: "French Fries", urdu: "فرنچ فرائز", price: 150, category: "🍟 Sides", keywords: ["fries", "french"] },
  { name: "Coleslaw", urdu: "کول سلا", price: 80, category: "🍟 Sides", keywords: ["coleslaw", "salad"] },
  // Drinks
  { name: "Pepsi (500ml)", urdu: "پیپسی", price: 80, category: "🥤 Drinks", keywords: ["pepsi", "drink", "cold"] },
  { name: "Lassi", urdu: "لسی", price: 120, category: "🥤 Drinks", keywords: ["lassi"] },
];

// In-memory storage
const carts = {};
const sessions = {}; // track conversation state
const ORDERS_FILE = path.join(__dirname, "orders.json");

// Load existing orders
function loadOrders() {
  try {
    if (fs.existsSync(ORDERS_FILE)) {
      return JSON.parse(fs.readFileSync(ORDERS_FILE, "utf8"));
    }
  } catch (e) {}
  return [];
}

// Save order to JSON file
function saveOrder(order) {
  const orders = loadOrders();
  orders.push(order);
  fs.writeFileSync(ORDERS_FILE, JSON.stringify(orders, null, 2));
  console.log("Order saved:", order.id);
}

function generateOrderId() {
  return "ORD-" + Date.now().toString().slice(-6);
}

function menuText() {
  const categories = [...new Set(MENU.map((m) => m.category))];
  let text = `📋 *${RESTAURANT.name} — Menu*\n\n`;
  categories.forEach((cat) => {
    text += `*${cat}*\n`;
    MENU.filter((m) => m.category === cat).forEach((m) => {
      text += `  • ${m.name} (${m.urdu}) — Rs ${m.price}\n`;
    });
    text += "\n";
  });
  text += `Item ka naam likh k order karein.\nMisaal: "zinger burger order" ya "fries chahiye"`;
  return text;
}

function cartSummary(from) {
  const cart = carts[from] || [];
  if (!cart.length) return null;
  const total = cart.reduce((s, i) => s + i.price, 0);
  const items = cart.map((i) => `• ${i.name} — Rs ${i.price}`).join("\n");
  return { items, total };
}

function findItems(text) {
  const t = text.toLowerCase();
  return MENU.filter((m) => m.keywords.some((k) => t.includes(k)));
}

function getReply(from, text, msgData) {
  const t = text.toLowerCase().trim();
  carts[from] = carts[from] || [];
  sessions[from] = sessions[from] || { step: "main", name: null, address: null };
  const session = sessions[from];

  // If waiting for customer name
  if (session.step === "waiting_name") {
    session.name = text.trim();
    session.step = "waiting_address";
    return `Shukriya ${session.name}! 😊\n\nAb apna *delivery address* likhein:\n(Ya "pickup" likhein agar khud lene aana chahte hain)`;
  }

  // If waiting for delivery address
  if (session.step === "waiting_address") {
    session.address = text.trim();
    session.step = "main";

    const summary = cartSummary(from);
    if (!summary) {
      session.step = "main";
      return `Address save ho gaya! Abhi menu dekhein aur order karein.`;
    }

    // Confirm order
    const orderId = generateOrderId();
    const isPickup = text.toLowerCase().includes("pickup");

    const order = {
      id: orderId,
      timestamp: new Date().toISOString(),
      customer_name: session.name,
      phone: from,
      items: carts[from].map((i) => i.name).join(", "),
      total: summary.total,
      delivery_type: isPickup ? "Pickup" : "Delivery",
      address: isPickup ? "Pickup" : session.address,
      status: "Confirmed",
    };

    saveOrder(order);
    carts[from] = [];
    session.name = null;
    session.address = null;

    const locationMsg = isPickup
      ? `📍 Hamare paas aaein: ${RESTAURANT.address}\nMap: ${RESTAURANT.googleMaps}`
      : `🛵 Delivery address: ${session.address}\nHum 30-45 min mein pohonch jaenge!`;

    return `🎉 *Order Confirm! #${orderId}*\n\n${summary.items}\n\n💰 Total: Rs ${summary.total}\n👤 Naam: ${order.customer_name}\n🚚 ${order.delivery_type}\n\n${locationMsg}\n\nShukriya *${RESTAURANT.name}* ki taraf se! 🙏\nKoi masla ho to call karein: ${RESTAURANT.phone}`;
  }

  // Main conversation
  if (/(salam|assalam|hi|hello|asalam|start)/.test(t)) {
    return `Walaikum Assalam! 👋 *${RESTAURANT.name}* mein khush aamdeed!\n\nAp kya karna chahte hain?\n\n1️⃣ "menu" — Menu dekhein\n2️⃣ "order" — Order karein\n3️⃣ "location" — Hamari location\n4️⃣ "hours" — Timings`;
  }

  if (/(menu|qeemat|price|rate|kya hai)/.test(t)) return menuText();

  if (/(hour|time|kab|khulta|band|timing)/.test(t)) {
    return `🕒 *Timings:*\n${RESTAURANT.hours}\n\nRoz khulay hain, 7 din a week!`;
  }

  if (/(location|address|kahan|pata|map|direction)/.test(t)) {
    return `📍 *Hamari Location:*\n${RESTAURANT.address}\n\nGoogle Maps: ${RESTAURANT.googleMaps}\n\nYa call karein: ${RESTAURANT.phone}`;
  }

  if (/(cart|mera order|kya add|summary)/.test(t)) {
    const summary = cartSummary(from);
    if (!summary) return `Aap ka cart khali hai. "menu" likh k order shuru karein.`;
    return `🛒 *Aap ka Cart:*\n${summary.items}\n\n💰 Total: Rs ${summary.total}\n\n"checkout" likh k order confirm karein.`;
  }

  if (/(checkout|confirm|order kar do|place order|done|bas)/.test(t)) {
    const summary = cartSummary(from);
    if (!summary) return `Cart khali hai. Pehle "menu" se kuch add karein.`;
    session.step = "waiting_name";
    return `✅ *Order Summary:*\n${summary.items}\n\n💰 Total: Rs ${summary.total}\n\nDelivery k liye apna *naam* likhein:`;
  }

  if (/(clear|cancel|hatao|remove)/.test(t)) {
    carts[from] = [];
    return `🗑️ Cart saaf ho gaya. "menu" likh k dobara order karein.`;
  }

  // Try to add items
  const found = findItems(t);
  if (found.length) {
    carts[from].push(...found);
    const summary = cartSummary(from);
    return `✅ *${found.map((f) => f.name).join(", ")}* add ho gaya!\n\n🛒 Cart total: Rs ${summary.total}\n\nKuch aur? Ya "checkout" likh k order confirm karein.`;
  }

  return `Samajh nahi aaya 😅\n\n"menu" — Menu dekhein\n"checkout" — Order confirm karein\n"location" — Address/Map\n"hours" — Timings\n"cart" — Cart dekhein`;
}

async function sendMessage(to, body) {
  try {
    await axios.post(
      `https://api.ultramsg.com/${ULTRAMSG_INSTANCE}/messages/chat`,
      { token: ULTRAMSG_TOKEN, to, body },
      { headers: { "Content-Type": "application/json" } }
    );
    console.log(`✅ Sent to ${to}`);
  } catch (err) {
    console.error("Send error:", err.response?.data || err.message);
  }
}

// Webhook
app.post("/webhook", async (req, res) => {
  try {
    const data = req.body;
    const msg = data.data;
    if (!msg || data.event_type !== "message_received") return res.sendStatus(200);
    if (msg.fromMe) return res.sendStatus(200);
    const from = msg.from;
    const text = msg.body;
    if (!text || !from) return res.sendStatus(200);
    console.log(`📩 From ${from}: ${text}`);
    const reply = getReply(from, text, msg);
    await sendMessage(from, reply);
    res.sendStatus(200);
  } catch (err) {
    console.error("Webhook error:", err.message);
    res.sendStatus(200);
  }
});

// View all orders (simple admin page)
app.get("/orders", (req, res) => {
  const orders = loadOrders();
  let html = `<html><head><style>
    body{font-family:sans-serif;padding:20px;max-width:900px;margin:0 auto}
    table{width:100%;border-collapse:collapse;margin-top:20px}
    th,td{border:1px solid #ddd;padding:8px;text-align:left;font-size:13px}
    th{background:#075E54;color:white}
    tr:nth-child(even){background:#f9f9f9}
    h1{color:#075E54}
  </style></head><body>
  <h1>📋 Orders — ${RESTAURANT.name}</h1>
  <p>Total orders: <strong>${orders.length}</strong></p>
  <table>
    <tr><th>#</th><th>Order ID</th><th>Time</th><th>Customer</th><th>Phone</th><th>Items</th><th>Total</th><th>Type</th><th>Address</th><th>Status</th></tr>
    ${orders.map((o, i) => `
      <tr>
        <td>${i + 1}</td>
        <td>${o.id}</td>
        <td>${new Date(o.timestamp).toLocaleString()}</td>
        <td>${o.customer_name}</td>
        <td>${o.phone}</td>
        <td>${o.items}</td>
        <td>Rs ${o.total}</td>
        <td>${o.delivery_type}</td>
        <td>${o.address}</td>
        <td>${o.status}</td>
      </tr>
    `).join("")}
  </table>
  </body></html>`;
  res.send(html);
});

// Download orders as CSV
app.get("/orders/csv", (req, res) => {
  const orders = loadOrders();
  const csv = [
    "Order ID,Time,Customer,Phone,Items,Total,Type,Address,Status",
    ...orders.map(o =>
      `${o.id},"${new Date(o.timestamp).toLocaleString()}","${o.customer_name}","${o.phone}","${o.items}",${o.total},"${o.delivery_type}","${o.address}","${o.status}"`
    )
  ].join("\n");
  res.setHeader("Content-Type", "text/csv");
  res.setHeader("Content-Disposition", "attachment; filename=orders.csv");
  res.send(csv);
});

app.get("/", (req, res) => res.send(`<h2>🍔 ${RESTAURANT.name} Bot is running ✅</h2><p><a href="/orders">View Orders</a> | <a href="/orders/csv">Download CSV</a></p>`));
app.get("/privacy", (req, res) => res.send(`<html><body style="font-family:sans-serif;max-width:600px;margin:40px auto"><h1>Privacy Policy</h1><p>We collect only your WhatsApp number and messages to process your food order. Data is not shared or sold.</p></body></html>`));

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`🍔 ${RESTAURANT.name} Bot running on port ${PORT}`));
