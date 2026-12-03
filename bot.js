
const http = require("http");
const fs = require("fs");
const crypto = require("crypto");

const BOT = "DEMİRLER UYG";
const VERSION = "3.0 PRO";
const PORT = process.env.PORT || 3000;
const TOKEN = process.env.BOT_API_TOKEN;
const OWNER = process.env.BOT_OWNER_ID;

const DB_FILE = "./database.json";

const defaults = {
  users: {},
  warnings: {},
  bans: {},
  permissions: {},
  customCommands: {},
  logs: [],
  xp: {},
  settings: {
    welcome: true,
    goodbye: true,
    antilink: false,
    antispam: true,
    antiflood: true,
    xpEnabled: true,
    maxWarnings: 3
  }
};

let db = defaults;

try {
  if (fs.existsSync(DB_FILE)) {
    db = {
      ...defaults,
      ...JSON.parse(fs.readFileSync(DB_FILE, "utf8"))
    };
  }
} catch (e) {
  console.error("Database error:", e.message);
}

function save() {
  const temp = DB_FILE + ".tmp";
  fs.writeFileSync(temp, JSON.stringify(db, null, 2));
  fs.renameSync(temp, DB_FILE);
}

const roles = {
  uye: 0,
  moderator: 50,
  yonetici: 80,
  kurucu: 100
};

const commandLevels = {
  help: 0,
  durum: 0,
  roller: 0,
  profil: 0,
  warn: 50,
  warns: 50,
  kick: 50,
  ban: 80,
  unban: 80,
  clearwarns: 80,
  rolver: 80,
  rolal: 80,
  izinver: 80,
  izinal: 80,
  izinler: 0,
  ayarlar: 80,
  ayarla: 80,
  loglar: 80,
  komutlar: 0,
  komutekle: 80,
  komutsil: 80
};

function role(id) {
  return db.users[id]?.role || "uye";
}

function level(id) {
  return roles[role(id)] || 0;
}

function log(actor, action, target = "-") {
  db.logs.push({
    actor,
    action,
    target,
    time: new Date().toISOString()
  });
  db.logs = db.logs.slice(-500);
}

function allowed(actor, cmd) {
  if (actor === OWNER) return true;

  const custom = db.permissions[actor] || [];

  if (custom.includes(cmd)) return true;

  return level(actor) >= (commandLevels[cmd] ?? 100);
}

function result(message) {
  return { bot: BOT, version: VERSION, message };
}

function execute(actor, input) {
  const args = input.trim().split(/\s+/);
  const cmd = args[0].replace("/", "").toLowerCase();
  const target = args[1];
  const value = args[2];

  if (db.bans[actor]) {
    return result("Bu hesap bot tarafından engellenmiş.");
  }

  if (db.customCommands[cmd]) {
    return result(db.customCommands[cmd]);
  }

  if (!Object.hasOwn(commandLevels, cmd)) {
    return result("Bilinmeyen komut. /help yaz.");
  }

  if (!allowed(actor, cmd)) {
    return result("Bu işlem için yetkin yok.");
  }

  if (target === actor &&
      ["ban", "kick", "rolal"].includes(cmd)) {
    return result("Bu işlemi kendine uygulayamazsın.");
  }

  if (target && level(target) >= level(actor) &&
      actor !== OWNER &&
      ["ban", "kick", "rolver", "rolal"].includes(cmd)) {
    return result("Daha yüksek veya eşit yetkiliyi yönetemezsin.");
  }

  switch (cmd) {
    case "help":
      return result(
        "DEMİRLER UYG KOMUTLARI\n" +
        "/warn @üye\n/warns @üye\n/clearwarns @üye\n" +
        "/ban @üye\n/unban @üye\n/kick @üye\n" +
        "/rolver @üye moderator\n/rolal @üye\n" +
        "/roller\n/izinver @üye ban\n/izinal @üye ban\n" +
        "/izinler\n/ayarlar\n/ayarla antilink true\n" +
        "/loglar\n/profil\n/komutekle isim cevap\n/komutsil isim"
      );

    case "durum":
      return result("Bot çalışıyor. Sürüm: " + VERSION);

    case "warn": {
      if (!target) return result("Üye belirt.");

      db.warnings[target] = (db.warnings[target] || 0) + 1;
      log(actor, "WARN", target);

      const count = db.warnings[target];

      if (count >= db.settings.maxWarnings) {
        db.bans[target] = {
          by: BOT,
          reason: "Uyarı sınırı aşıldı",
          time: new Date().toISOString()
        };
        log(BOT, "AUTO_BAN_RECORD", target);
        save();
        return result("Uyarı sınırı aşıldı. Yasaklama kaydı oluşturuldu.");
      }

      save();
      return result(target + " uyarıldı. Toplam: " + count);
    }

    case "warns":
      return result(
        target + " uyarı sayısı: " +
        (db.warnings[target] || 0)
      );

    case "clearwarns":
      if (!target) return result("Üye belirt.");
      db.warnings[target] = 0;
      log(actor, "CLEAR_WARNINGS", target);
      save();
      return result("Uyarılar temizlendi.");

    case "ban":
      if (!target) return result("Üye belirt.");
      db.bans[target] = {
        by: actor,
        time: new Date().toISOString()
      };
      log(actor, "BAN_RECORD", target);
      save();
      return result("Yasaklama kaydı oluşturuldu.");

    case "unban":
      if (!target) return result("Üye belirt.");
      delete db.bans[target];
      log(actor, "UNBAN_RECORD", target);
      save();
      return result("Yasaklama kaydı kaldırıldı.");

    case "kick":
      if (!target) return result("Üye belirt.");
      log(actor, "KICK_REQUEST", target);
      save();
      return result("Üye çıkarma isteği kaydedildi.");

    case "rolver": {
      const newRole = value?.toLowerCase();

      if (!target || !Object.hasOwn(roles, newRole)) {
        return result("Rol: uye, moderator, yonetici");
      }

      if (roles[newRole] >= level(actor)) {
        return result("Bu rolü veremezsin.");
      }

      db.users[target] = { role: newRole };
      log(actor, "ROLE_SET_" + newRole, target);
      save();
      return result(target + " rolü: " + newRole);
    }

    case "rolal":
      if (!target) return result("Üye belirt.");
      db.users[target] = { role: "uye" };
      log(actor, "ROLE_REMOVE", target);
      save();
      return result("Rol kaldırıldı.");

    case "roller":
      return result("Kurucu, Yönetici, Moderatör, Üye");

    case "izinver": {
      if (!target || !value || !Object.hasOwn(commandLevels, value)) {
        return result("Örnek: /izinver kullanıcı warn");
      }

      db.permissions[target] ||= [];
      if (!db.permissions[target].includes(value)) {
        db.permissions[target].push(value);
      }

      log(actor, "PERMISSION_ADD_" + value, target);
      save();
      return result("İzin verildi.");
    }

    case "izinal":
      if (!target || !value) return result("Üye ve komut belirt.");
      db.permissions[target] =
        (db.permissions[target] || []).filter(x => x !== value);
      log(actor, "PERMISSION_REMOVE", target);
      save();
      return result("İzin kaldırıldı.");

    case "izinler":
      return result(JSON.stringify(db.permissions));

    case "ayarlar":
      return result(JSON.stringify(db.settings, null, 2));

    case "ayarla": {
      const key = target;
      if (!Object.hasOwn(db.settings, key)) {
        return result("Bilinmeyen ayar.");
      }

      if (!["true", "false"].includes(value)) {
        return result("Değer true veya false olmalı.");
      }

      db.settings[key] = value === "true";
      log(actor, "SETTING_" + key, value);
      save();
      return result(key + " güncellendi.");
    }

    case "loglar":
      return result(JSON.stringify(db.logs.slice(-15), null, 2));

    case "profil":
      return result(
        "Rol: " + role(actor) +
        "\nXP: " + (db.xp[actor] || 0) +
        "\nUyarı: " + (db.warnings[actor] || 0)
      );

    case "komutekle": {
      if (!target || !value) return result("Örnek: /komutekle kurallar Grup kuralları");
      db.customCommands[target] = args.slice(2).join(" ");
      log(actor, "CUSTOM_COMMAND_ADD", target);
      save();
      return result("Özel komut oluşturuldu.");
    }

    case "komutsil":
      if (!target) return result("Komut adı belirt.");
      delete db.customCommands[target];
      log(actor, "CUSTOM_COMMAND_DELETE", target);
      save();
      return result("Özel komut silindi.");

    default:
      return result("Komut işlenemedi.");
  }
}

function processMessage(message) {
  const { actor, text, group, event } = message;

  if (!actor || !text || !group) {
    return result("Eksik mesaj bilgisi.");
  }

  if (!db.users[actor]) {
    db.users[actor] = { role: "uye" };
  }

  if (event === "join" && db.settings.welcome) {
    log(BOT, "WELCOME", actor);
    save();
    return result("Hoş geldin " + actor + "! DEMİRLER UYG burada.");
  }

  if (event === "leave" && db.settings.goodbye) {
    log(BOT, "GOODBYE", actor);
    save();
    return result("Görüşürüz " + actor + "!");
  }

  if (db.bans[actor]) {
    return result("Engellenmiş kullanıcı.");
  }

  if (db.settings.antilink &&
      /https?:\/\/|www\./i.test(text)) {
    log(BOT, "LINK_DETECTED", actor);
    save();
    return result("Link tespit edildi. Platform moderasyonu gerekiyor.");
  }

  const now = Date.now();
  db.lastMessages ||= {};

  const previous = db.lastMessages[actor] || [];
  const recent = previous.filter(t => now - t < 5000);

  recent.push(now);
  db.lastMessages[actor] = recent;

  if (db.settings.antiflood && recent.length >= 5) {
    db.warnings[actor] = (db.warnings[actor] || 0) + 1;
    log(BOT, "FLOOD_WARNING", actor);
    save();
    return result("Flood tespit edildi. Uyarı kaydedildi.");
  }

  if (db.settings.xpEnabled && !text.startsWith("/")) {
    db.xp[actor] = (db.xp[actor] || 0) + 1;
    save();
  }

  if (text.startsWith("/")) {
    return execute(actor, text);
  }

  return result("Mesaj kontrol edildi.");
}

const server = http.createServer((req, res) => {
  res.setHeader("Content-Type", "application/json; charset=utf-8");

  if (req.method === "GET" && req.url === "/") {
    res.end(JSON.stringify({
      bot: BOT,
      version: VERSION,
      status: "online",
      features: Object.keys(defaults.settings)
    }));
    return;
  }

  if (req.method !== "POST" ||
      !["/command", "/message"].includes(req.url)) {
    res.writeHead(404);
    res.end(JSON.stringify({ error: "Not found" }));
    return;
  }

  if (!TOKEN ||
      req.headers.authorization !== "Bearer " + TOKEN) {
    res.writeHead(401);
    res.end(JSON.stringify({ error: "Unauthorized" }));
    return;
  }

  let body = "";

  req.on("data", chunk => {
    body += chunk;
    if (body.length > 20000) req.destroy();
  });

  req.on("end", () => {
    try {
      const data = JSON.parse(body);

      if (typeof data.actor !== "string" ||
          data.actor.length > 100) {
        throw new Error("Geçersiz kullanıcı.");
      }

      if (data.actor === OWNER) {
        db.users[OWNER] = { role: "kurucu" };
      }

      const output = req.url === "/command"
        ? execute(data.actor, String(data.command || ""))
        : processMessage(data);

      save();
      res.end(JSON.stringify(output));
    } catch (e) {
      res.writeHead(400);
      res.end(JSON.stringify({ error: e.message }));
    }
  });
});

if (!TOKEN || !OWNER) {
  console.error("BOT_API_TOKEN ve BOT_OWNER_ID ayarlanmalı.");
}

server.listen(PORT, () => {
  console.log(BOT + " " + VERSION + " başlatıldı.");
});
