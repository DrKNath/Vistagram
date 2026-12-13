import http from 'http';
import { app } from './src/app.js';
import { Server } from 'socket.io';
import { setIO } from './src/sockets/io.js';
import { registerChatSocket } from './src/modules/chat/chat.socket.js';

const server = http.createServer(app);
const PORT = process.env.PORT || 1337;
const siteOrigin = process.env.SITE_ORIGIN?.trim() || `http://localhost:${PORT}`;

export const io = new Server(server, {
    cors: { origin: siteOrigin, credentials: true }
});

setIO(io);
registerChatSocket(io);

server.listen(PORT, () => {
    console.log(`Serveur démarré sur http://localhost:${PORT}`);
});
