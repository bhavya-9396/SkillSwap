const nodemailer = require("nodemailer");

const express = require("express");
const sqlite3 = require("sqlite3").verbose();
const bcrypt = require("bcryptjs");
const session = require("express-session");

const open = require("open");

const app = express();
const db = new sqlite3.Database("database.db");

app.use(express.static("public"));
app.use(express.urlencoded({ extended: true }));
app.use(express.json());

app.use(
  session({
    secret: "skillswap_secret",
    resave: false,
    saveUninitialized: true,
  })
);

/* DATABASE SETUP */
db.serialize(() => {
  db.run(`CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT,
    email TEXT UNIQUE,
    password TEXT,
    credits INTEGER DEFAULT 10
  )`);

  db.run(`CREATE TABLE IF NOT EXISTS skills (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER,
    title TEXT,
    description TEXT
  )`);

  db.run(`CREATE TABLE IF NOT EXISTS requests (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    skill_id INTEGER,
    requester_id INTEGER,
    status TEXT
  )`);
});

const transporter = nodemailer.createTransport({
  service: "gmail",
  auth: {
    user: "skillswapnotifications@gmail.com",
    pass: "xnky jxul vcca uhen"
  }
});

/* AUTH */
app.post("/register", (req, res) => {
  const { name, email, password } = req.body;
  const hashed = bcrypt.hashSync(password, 8);

  db.run(
    "INSERT INTO users (name,email,password) VALUES (?,?,?)",
    [name, email, hashed],
    (err) => {
      if (err) return res.send("User already exists");
      res.redirect("/login.html");
    }
  );
});

app.post("/login", (req, res) => {
  const { email, password } = req.body;

  db.get("SELECT * FROM users WHERE email=?", [email], (err, user) => {
    if (!user || !bcrypt.compareSync(password, user.password)) {
      return res.send("Invalid credentials");
    }
    req.session.user = user;
    res.redirect("/dashboard.html");
  });
});

app.get("/logout", (req, res) => {
  req.session.destroy();
  res.redirect("/login.html");
});

/* AUTH MIDDLEWARE */
function auth(req, res, next) {
  if (!req.session.user) return res.redirect("/login.html");
  next();
}

/* SKILLS */
app.post("/add-skill", auth, (req, res) => {
  const { title, description } = req.body;
  db.run(
    "INSERT INTO skills (user_id,title,description) VALUES (?,?,?)",
    [req.session.user.id, title, description],
    () => res.redirect("/dashboard.html")
  );
});

app.get("/skills", auth, (req, res) => {
  db.all(
    `SELECT skills.*, users.name FROM skills 
     JOIN users ON users.id = skills.user_id`,
    [],
    (err, rows) => res.json(rows)
  );
});

/* REQUEST SESSION */
app.post("/request/:skillId", auth, (req, res) => {
  const skillId = req.params.skillId;

  db.get(
    `SELECT skills.*, users.email, users.name 
     FROM skills 
     JOIN users ON users.id = skills.user_id
     WHERE skills.id = ?`,
    [skillId],
    (err, skill) => {

      if (!skill) return res.send("Skill not found");

      // Save request
      db.run(
        "INSERT INTO requests (skill_id, requester_id, status) VALUES (?,?,?)",
        [skillId, req.session.user.id, "Pending"]
      );

      // Email options
     const mailOptions = {
  from: "skillswap.team@gmail.com",
  to: skill.email,
  subject: "Someone wants to learn your skill!",
  text: `
Hello ${skill.name},

${req.session.user.name} wants to learn your skill: ${skill.title}

Learner Details:
Name: ${req.session.user.name}
Email: ${req.session.user.email}

You can contact them via email and schedule the learning session.

SkillSwap Team
`
};

      transporter.sendMail(mailOptions, (error, info) => {
        if (error) {
          console.log(error);
        } else {
          console.log("Email sent: " + info.response);
        }
      });

      res.redirect("/dashboard.html?message=request_sent");
    }
  );
});

const url = "http://localhost:3000";

app.listen(3000, () => {
  console.log("Server running at http://localhost:3000");
  open.default("http://localhost:3000"); // This opens your browser automatically
});