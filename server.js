
const express = require("express");
const http = require("http");
const { Server } = require("socket.io");
const mongoose = require("mongoose");

const app = express();
const server = http.createServer(app);
const io = new Server(server);

app.use(express.static("public"));

mongoose.connect("mongodb://127.0.0.1:27017/proChat")
.then(()=>console.log("MongoDB Connected"))
.catch(err=>console.log(err));

const messageSchema = new mongoose.Schema({
  sender: String,
  receiver: String,
  room: String,
  message: String,
  seen: { type: Boolean, default: false },
  time: { type: Date, default: Date.now }
});

const Message = mongoose.model("Message", messageSchema);

let onlineUsers = {};

io.on("connection", (socket) => {

  socket.on("setUsername", async (username) => {
    socket.username = username;
    onlineUsers[username] = socket.id;

    io.emit("onlineUsers", Object.keys(onlineUsers));

    const oldMessages = await Message.find({
      $or: [{ sender: username }, { receiver: username }]
    });

    socket.emit("loadMessages", oldMessages);
  });

  // Private Message
  socket.on("privateMessage", async ({ to, message }) => {
    console.log("Sender =", socket.username);
console.log("Receiver =", to);
console.log("Online Users =", onlineUsers);

    const receiverId = onlineUsers[to];

    const newMsg = await Message.create({
      sender: socket.username,
      receiver: to,
      message
    });

    if (receiverId) {
      io.to(receiverId).emit("privateMessage", newMsg);
    }

    socket.emit("privateMessage", newMsg);
  });

  // Seen Feature
  socket.on("messageSeen", async (id) => {
    await Message.findByIdAndUpdate(id, { seen: true });
  });

  // Group Join
  socket.on("joinRoom", async (room) => {
    socket.join(room);
    socket.room = room;

    const roomMessages = await Message.find({ room });

    socket.emit("roomHistory", roomMessages);
  });

  // Group Message
  socket.on("roomMessage", async (msg) => {
    const newMsg = await Message.create({
      sender: socket.username,
      room: socket.room,
      message: msg
    });

    io.to(socket.room).emit("roomMessage", newMsg);
  });

  // Typing
  socket.on("typing", (to) => {
    const receiverId = onlineUsers[to];
    if(receiverId){
      io.to(receiverId).emit("typing", socket.username);
    }
  });

  socket.on("stopTyping", (to) => {
    const receiverId = onlineUsers[to];
    if(receiverId){
      io.to(receiverId).emit("stopTyping");
    }
  });

  socket.on("disconnect", () => {
    delete onlineUsers[socket.username];
    io.emit("onlineUsers", Object.keys(onlineUsers));
  });

});

server.listen(3000, ()=>console.log("Server running on 3000"));