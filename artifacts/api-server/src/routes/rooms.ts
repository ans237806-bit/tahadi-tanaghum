import { randomBytes, randomUUID } from "node:crypto";
import { Router, type IRouter } from "express";
import { and, eq } from "drizzle-orm";
import { db, roomPlayersTable, roomsTable } from "@workspace/db";
import {
  CreateRoomBody,
  CreateRoomResponse,
  GetRoomParams,
  GetRoomQueryParams,
  GetRoomResponse,
  JoinRoomBody,
  JoinRoomParams,
  JoinRoomResponse,
  SubmitGuessBody,
  SubmitGuessParams,
  SubmitGuessResponse,
} from "@workspace/api-zod";
import { getGamePack, GAME_TOTAL_ROUNDS } from "../lib/game-puzzles";

const router: IRouter = Router();
const ROOM_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const ONLINE_WINDOW_MS = 25_000;

function makeRoomCode(): string {
  const bytes = randomBytes(6);
  return Array.from(bytes, (byte) => ROOM_ALPHABET[byte % ROOM_ALPHABET.length]).join("");
}

function normalizeAnswer(value: string): string {
  return value
    .toLocaleLowerCase("ar")
    .normalize("NFD")
    .replace(/[\u064B-\u065F\u0670\u0640]/g, "")
    .replace(/[أإآٱ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/[^\p{L}\p{N}]+/gu, "");
}

async function makeRoomView(code: string, playerToken: string) {
  const [room] = await db.select().from(roomsTable).where(eq(roomsTable.code, code));
  if (!room) return null;

  const players = await db
    .select()
    .from(roomPlayersTable)
    .where(eq(roomPlayersTable.roomCode, code))
    .orderBy(roomPlayersTable.seat);
  const currentPlayer = players.find((player) => player.token === playerToken);
  if (!currentPlayer) return null;

  const gamePack = getGamePack(room.difficulty, room.pack);
  const puzzle = gamePack?.puzzles[room.roundIndex];
  const view = {
    roomCode: room.code,
    status: room.status,
    round: Math.min(room.roundIndex + 1, GAME_TOTAL_ROUNDS),
    totalRounds: GAME_TOTAL_ROUNDS,
    difficulty: room.difficulty,
    pack: room.pack,
    packTitle: gamePack?.title ?? "مجموعة غير معروفة",
    players: players.map((player) => ({
      seat: player.seat,
      playerName: player.playerName,
      online: Date.now() - player.lastSeen.getTime() <= ONLINE_WINDOW_MS,
    })),
    yourSeat: currentPlayer.seat,
    yourClue:
      room.status === "playing" && puzzle
        ? puzzle.clues[currentPlayer.seat - 1]
        : null,
    attempts: room.attempts,
    notice: room.notice,
  };

  return view;
}

async function refreshPlayerPresence(code: string, token: string): Promise<boolean> {
  const updated = await db
    .update(roomPlayersTable)
    .set({ lastSeen: new Date() })
    .where(and(eq(roomPlayersTable.roomCode, code), eq(roomPlayersTable.token, token)))
    .returning({ token: roomPlayersTable.token });
  return updated.length > 0;
}

router.post("/rooms", async (req, res): Promise<void> => {
  const parsed = CreateRoomBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const playerToken = randomUUID();
  const roomCode = makeRoomCode();
  await db.insert(roomsTable).values({
    code: roomCode,
    difficulty: parsed.data.difficulty,
    pack: parsed.data.pack,
  });
  await db.insert(roomPlayersTable).values({
    token: playerToken,
    roomCode,
    seat: 1,
    playerName: parsed.data.playerName.trim(),
  });
  const view = await makeRoomView(roomCode, playerToken);
  res.status(201).json(CreateRoomResponse.parse({ roomCode, playerToken, seat: 1, view }));
});

router.post("/rooms/:code/join", async (req, res): Promise<void> => {
  const params = JoinRoomParams.safeParse(req.params);
  const body = JoinRoomBody.safeParse(req.body);
  if (!params.success || !body.success) {
    res.status(400).json({ error: "رمز الغرفة أو الاسم غير صالح." });
    return;
  }

  const roomCode = params.data.code.toUpperCase();
  const playerToken = randomUUID();
  const outcome = await db.transaction(async (tx) => {
    const [room] = await tx
      .select()
      .from(roomsTable)
      .where(eq(roomsTable.code, roomCode))
      .for("update");
    if (!room) return { error: "not_found" as const };
    if (room.status !== "waiting") return { error: "started" as const };

    const players = await tx
      .select()
      .from(roomPlayersTable)
      .where(eq(roomPlayersTable.roomCode, roomCode))
      .orderBy(roomPlayersTable.seat);
    if (players.length >= 3) return { error: "full" as const };

    const seat = players.length + 1;
    await tx.insert(roomPlayersTable).values({
      token: playerToken,
      roomCode,
      seat,
      playerName: body.data.playerName.trim(),
    });
    if (seat === 3) {
      await tx.update(roomsTable).set({ status: "playing", notice: "اكتمل الفريق! بدأ التحدي." }).where(eq(roomsTable.code, roomCode));
    }
    return { seat };
  });

  if ("error" in outcome) {
    if (outcome.error === "not_found") {
      res.status(404).json({ error: "لم نعثر على هذه الغرفة." });
      return;
    }
    res.status(409).json({
      error: outcome.error === "full" ? "اكتمل عدد اللاعبين." : "بدأت اللعبة بالفعل.",
    });
    return;
  }

  const view = await makeRoomView(roomCode, playerToken);
  res.json(JoinRoomResponse.parse({ roomCode, playerToken, seat: outcome.seat, view }));
});

router.get("/rooms/:code", async (req, res): Promise<void> => {
  const params = GetRoomParams.safeParse(req.params);
  const query = GetRoomQueryParams.safeParse(req.query);
  if (!params.success || !query.success) {
    res.status(400).json({ error: "طلب الغرفة غير صالح." });
    return;
  }
  const roomCode = params.data.code.toUpperCase();
  const present = await refreshPlayerPresence(roomCode, query.data.playerToken);
  if (!present) {
    res.status(404).json({ error: "لم نعثر على الغرفة أو اللاعب." });
    return;
  }
  const view = await makeRoomView(roomCode, query.data.playerToken);
  if (!view) {
    res.status(404).json({ error: "لم نعثر على الغرفة أو اللاعب." });
    return;
  }
  res.json(GetRoomResponse.parse(view));
});

router.post("/rooms/:code/guess", async (req, res): Promise<void> => {
  const params = SubmitGuessParams.safeParse(req.params);
  const body = SubmitGuessBody.safeParse(req.body);
  if (!params.success || !body.success) {
    res.status(400).json({ error: "الإجابة غير صالحة." });
    return;
  }
  const roomCode = params.data.code.toUpperCase();
  const outcome = await db.transaction(async (tx) => {
    const [room] = await tx
      .select()
      .from(roomsTable)
      .where(eq(roomsTable.code, roomCode))
      .for("update");
    if (!room) return { error: "not_found" as const };

    const [player] = await tx
      .select()
      .from(roomPlayersTable)
      .where(and(eq(roomPlayersTable.roomCode, roomCode), eq(roomPlayersTable.token, body.data.playerToken)));
    if (!player) return { error: "not_found" as const };
    if (room.status !== "playing") return { error: "inactive" as const };

    const gamePack = getGamePack(room.difficulty, room.pack);
    const puzzle = gamePack?.puzzles[room.roundIndex];
    if (!puzzle) return { error: "inactive" as const };
    const normalizedGuess = normalizeAnswer(body.data.answer);
    const isCorrect = puzzle.answers.some((answer) => normalizeAnswer(answer) === normalizedGuess);

    if (!isCorrect) {
      await tx
        .update(roomsTable)
        .set({ attempts: room.attempts + 1, notice: "لم تصب الإجابة هذه المرة. ناقشوا الأدلة وجرّبوا مجددًا." })
        .where(eq(roomsTable.code, roomCode));
      await tx.update(roomPlayersTable).set({ lastSeen: new Date() }).where(eq(roomPlayersTable.token, body.data.playerToken));
      return { ok: true as const };
    }

    const nextRoundIndex = room.roundIndex + 1;
    const isComplete = nextRoundIndex >= GAME_TOTAL_ROUNDS;
    await tx
      .update(roomsTable)
      .set({
        roundIndex: nextRoundIndex,
        status: isComplete ? "complete" : "playing",
        attempts: 0,
        notice: isComplete ? "رائع! أكملتم المراحل العشرين بتناغم." : "إجابة صحيحة! انتقلتم إلى المرحلة التالية.",
      })
      .where(eq(roomsTable.code, roomCode));
    await tx.update(roomPlayersTable).set({ lastSeen: new Date() }).where(eq(roomPlayersTable.token, body.data.playerToken));
    return { ok: true as const };
  });

  if ("error" in outcome) {
    if (outcome.error === "not_found") {
      res.status(404).json({ error: "لم نعثر على الغرفة أو اللاعب." });
      return;
    }
    if (outcome.error === "inactive") {
      res.status(409).json({ error: "لا توجد مرحلة نشطة الآن." });
      return;
    }
    return;
  }

  const view = await makeRoomView(roomCode, body.data.playerToken);
  res.json(SubmitGuessResponse.parse(view));
});

export default router;
