// WebSocket Server for Bingo Game
import { serve } from "https://deno.land/std@0.200.0/http/server.ts";
import { BingoGame } from "./game.ts";
import { createToken, verifyToken, verifyAdmin, generatePlayerId, generateRoomId } from "./auth.ts";

// Create game instance
const game = new BingoGame('75ball');
const roomId = generateRoomId();

// Track WebSocket connections
const connections = new Map<string, WebSocket>();

// Broadcast to all connected clients
function broadcast(data: any) {
  const message = JSON.stringify(data);
  connections.forEach((ws, id) => {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(message);
    }
  });
}

// Broadcast to specific clients
function broadcastToRoom(data: any) {
  const message = JSON.stringify(data);
  connections.forEach((ws, id) => {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(message);
    }
  });
}

// Handle incoming messages
async function handleMessage(ws: WebSocket, playerId: string, data: any) {
  try {
    switch (data.type) {
      case 'register':
        await handleRegister(ws, playerId, data);
        break;
      
      case 'auth':
        await handleAuth(ws, playerId, data);
        break;
      
      case 'join_room':
        handleJoinRoom(ws, playerId, data);
        break;
      
      case 'mark':
        handleMarkNumber(playerId, data);
        break;
      
      case 'claim_win':
        handleClaimWin(playerId, data);
        break;
      
      case 'chat':
        handleChat(playerId, data);
        break;
      
      case 'admin_start':
        handleAdminStart(playerId, data);
        break;
      
      case 'admin_stop':
        handleAdminStop(playerId, data);
        break;
      
      case 'admin_call':
        handleAdminCall(playerId, data);
        break;
      
      case 'admin_reset':
        handleAdminReset(playerId, data);
        break;
      
      case 'admin_announce':
        handleAdminAnnounce(playerId, data);
        break;
      
      case 'ping':
        ws.send(JSON.stringify({ type: 'pong', timestamp: Date.now() }));
        break;
      
      default:
        ws.send(JSON.stringify({ 
          type: 'error', 
          message: 'Unknown message type' 
        }));
    }
  } catch (error) {
    console.error('Error handling message:', error);
    ws.send(JSON.stringify({ 
      type: 'error', 
      message: 'Internal server error' 
    }));
  }
}

async function handleRegister(ws: WebSocket, playerId: string, data: any) {
  const { name, phone, stake, boardId, gameType, payment } = data;
  
  // Create player
  const player = {
    id: playerId,
    name,
    phone,
    stake,
    gameType,
    boardId,
    payment,
    balance: payment,
    markedNumbers: [],
    hasWon: false,
    winPattern: null,
    winAmount: 0,
    joinedAt: new Date(),
    lastActive: new Date(),
    isOnline: true
  };
  
  // Check if admin
  const isAdmin = phone === '0918203416' && verifyAdmin(data.password || '');
  
  // Add to game
  const added = game.addPlayer(player);
  
  if (!added) {
    ws.send(JSON.stringify({
      type: 'error',
      message: 'Game is full'
    }));
    return;
  }
  
  // Create JWT token
  const token = await createToken({
    id: playerId,
    name,
    phone,
    isAdmin,
    roomId,
    stake,
    gameType,
    payment,
    balance: payment,
    joinedAt: new Date()
  });
  
  // Send success response
  ws.send(JSON.stringify({
    type: 'auth_success',
    playerId,
    token,
    roomId,
    isAdmin,
    gameType,
    stake
  }));
  
  // Broadcast player joined
  broadcast({
    type: 'player_joined',
    playerId,
    playerName: name,
    totalPlayers: game.players.size,
    timestamp: Date.now()
  });
  
  // Send room info
  sendRoomInfo(ws);
}

async function handleAuth(ws: WebSocket, playerId: string, data: any) {
  const { token, playerId: oldPlayerId } = data;
  
  const payload = await verifyToken(token);
  
  if (!payload || payload.sub !== oldPlayerId) {
    ws.send(JSON.stringify({
      type: 'error',
      message: 'Invalid token'
    }));
    return;
  }
  
  // Update player status
  game.updatePlayerStatus(oldPlayerId, true);
  
  ws.send(JSON.stringify({
    type: 'auth_success',
    playerId: oldPlayerId,
    token,
    roomId: payload.roomId,
    isAdmin: payload.isAdmin,
    gameType: payload.gameType || '75ball',
    stake: payload.stake || 25
  }));
  
  sendRoomInfo(ws);
}

function handleJoinRoom(ws: WebSocket, playerId: string, data: any) {
  sendRoomInfo(ws);
}

function handleMarkNumber(playerId: string, data: any) {
  const { number } = data;
  game.markNumber(playerId, number);
}

function handleClaimWin(playerId: string, data: any) {
  const player = game.players.get(playerId);
  
  if (!player || !game.state.isActive) {
    return;
  }
  
  // Verify win (in real implementation, check pattern)
  const winPattern = game.checkWinPattern(player);
  
  if (winPattern) {
    player.hasWon = true;
    player.winPattern = winPattern;
    player.winAmount = game.calculateWinAmount(player.stake);
    
    // Broadcast winner
    broadcast({
      type: 'winner',
      playerId,
      playerName: player.name,
      pattern: winPattern,
      amount: player.winAmount,
      timestamp: Date.now()
    });
  }
}

function handleChat(playerId: string, data: any) {
  const player = game.players.get(playerId);
  
  if (!player) return;
  
  broadcast({
    type: 'chat',
    playerId,
    playerName: player.name,
    message: data.message,
    timestamp: Date.now()
  });
}

function handleAdminStart(playerId: string, data: any) {
  const player = game.players.get(playerId);
  
  if (!player || !verifyAdmin(data.password)) {
    return;
  }
  
  const started = game.startGame();
  
  if (started) {
    // Start auto calling
    game.startAutoCalling(7000);
    
    broadcast({
      type: 'game_started',
      timestamp: Date.now(),
      gameType: game.state.gameType
    });
  }
}

function handleAdminStop(playerId: string, data: any) {
  const player = game.players.get(playerId);
  
  if (!player || !verifyAdmin(data.password)) {
    return;
  }
  
  game.stopGame();
  
  broadcast({
    type: 'game_stopped',
    timestamp: Date.now()
  });
}

function handleAdminCall(playerId: string, data: any) {
  const player = game.players.get(playerId);
  
  if (!player || !verifyAdmin(data.password)) {
    return;
  }
  
  const number = game.callNumber();
  
  if (number) {
    broadcast({
      type: 'number_called',
      number,
      timestamp: Date.now(),
      totalCalled: game.state.calledNumbers.length
    });
  }
}

function handleAdminReset(playerId: string, data: any) {
  const player = game.players.get(playerId);
  
  if (!player || !verifyAdmin(data.password)) {
    return;
  }
  
  // Reset game state
  game.state.isActive = false;
  game.state.calledNumbers = [];
  game.state.currentNumber = null;
  game.state.winners = [];
  game.state.startTime = null;
  game.state.endTime = null;
  
  // Reset players
  game.players.forEach(p => {
    p.markedNumbers = [];
    p.hasWon = false;
    p.winPattern = null;
    p.winAmount = 0;
  });
  
  broadcast({
    type: 'game_reset',
    timestamp: Date.now()
  });
}

function handleAdminAnnounce(playerId: string, data: any) {
  const player = game.players.get(playerId);
  
  if (!player || !verifyAdmin(data.password)) {
    return;
  }
  
  broadcast({
    type: 'announcement',
    message: data.message,
    timestamp: Date.now(),
    from: 'Admin'
  });
}

function sendRoomInfo(ws: WebSocket) {
  const stats = game.getPlayerStats();
  
  ws.send(JSON.stringify({
    type: 'room_info',
    roomId,
    gameActive: game.state.isActive,
    calledNumbers: game.state.calledNumbers,
    currentNumber: game.state.currentNumber,
    players: Array.from(game.players.values()).map(p => ({
      id: p.id,
      name: p.name,
      stake: p.stake,
      gameType: p.gameType,
      hasWon: p.hasWon,
      isOnline: p.isOnline
    })),
    winners: game.state.winners,
    stats,
    timestamp: Date.now()
  }));
}

// Deno WebSocket server
serve((req) => {
  const upgrade = req.headers.get("upgrade") || "";
  if (upgrade.toLowerCase() != "websocket") {
    return new Response("Not a WebSocket request", { status: 400 });
  }

  const { socket, response } = Deno.upgradeWebSocket(req);

  const playerId = generatePlayerId();
  connections.set(playerId, socket);

  socket.onopen = () => {
    console.log(`Player ${playerId} connected`);
  };

  socket.onmessage = (e) => {
    try {
      const data = JSON.parse(e.data);
      handleMessage(socket, playerId, data);
    } catch (error) {
      console.error('Error parsing message:', error);
    }
  };

  socket.onclose = () => {
    console.log(`Player ${playerId} disconnected`);
    connections.delete(playerId);
    
    // Update player status
    game.updatePlayerStatus(playerId, false);
    
    // Broadcast player left
    const player = game.players.get(playerId);
    if (player) {
      broadcast({
        type: 'player_left',
        playerId,
        playerName: player.name,
        totalPlayers: game.players.size,
        timestamp: Date.now()
      });
    }
  };

  socket.onerror = (error) => {
    console.error(`WebSocket error for player ${playerId}:`, error);
  };

  return response;
}, { port: 8080 });

console.log(`Bingo WebSocket server running on ws://localhost:8080`);
console.log(`Room ID: ${roomId}`);