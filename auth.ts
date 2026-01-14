// Authentication utilities
import { create, verify } from "https://deno.land/x/djwt@v2.9.1/mod.ts";

const JWT_SECRET = Deno.env.get("JWT_SECRET") || "assefa-bingo-secret-2024";
const ADMIN_PASSWORD = Deno.env.get("ADMIN_PASSWORD") || "asse2123";

export interface User {
  id: string;
  name: string;
  phone: string;
  isAdmin: boolean;
  roomId: string;
  stake: number;
  gameType: string;
  payment: number;
  balance: number;
  joinedAt: Date;
}

export async function createToken(user: User): Promise<string> {
  const payload = {
    sub: user.id,
    name: user.name,
    phone: user.phone,
    isAdmin: user.isAdmin,
    roomId: user.roomId,
    exp: Date.now() + 7 * 24 * 60 * 60 * 1000, // 7 days
  };

  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(JWT_SECRET),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"]
  );

  return await create({ alg: "HS256", typ: "JWT" }, payload, key);
}

export async function verifyToken(token: string): Promise<any> {
  try {
    const key = await crypto.subtle.importKey(
      "raw",
      new TextEncoder().encode(JWT_SECRET),
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["sign", "verify"]
    );

    return await verify(token, key);
  } catch {
    return null;
  }
}

export function verifyAdmin(password: string): boolean {
  return password === ADMIN_PASSWORD;
}

export function generatePlayerId(): string {
  return `player_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
}

export function generateRoomId(): string {
  const letters = 'BCDFGHJKLMNPQRSTVWXYZ';
  let roomId = '';
  for (let i = 0; i < 4; i++) {
    roomId += letters[Math.floor(Math.random() * letters.length)];
  }
  return roomId;
}