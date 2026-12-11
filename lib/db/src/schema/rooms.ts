import { pgTable, text, integer, timestamp, uniqueIndex } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const roomsTable = pgTable("game_rooms", {
  code: text("code").primaryKey(),
  roundIndex: integer("round_index").notNull().default(0),
  status: text("status").notNull().default("waiting"),
  difficulty: text("difficulty").notNull().default("easy"),
  pack: integer("pack").notNull().default(1),
  attempts: integer("attempts").notNull().default(0),
  notice: text("notice"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const roomPlayersTable = pgTable(
  "game_room_players",
  {
    token: text("token").primaryKey(),
    roomCode: text("room_code")
      .notNull()
      .references(() => roomsTable.code, { onDelete: "cascade" }),
    seat: integer("seat").notNull(),
    playerName: text("player_name").notNull(),
    lastSeen: timestamp("last_seen", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex("game_room_players_room_seat_idx").on(table.roomCode, table.seat)],
);

export const insertRoomSchema = createInsertSchema(roomsTable);
export const insertRoomPlayerSchema = createInsertSchema(roomPlayersTable);
export type InsertRoom = z.infer<typeof insertRoomSchema>;
export type InsertRoomPlayer = z.infer<typeof insertRoomPlayerSchema>;
export type GameRoom = typeof roomsTable.$inferSelect;
export type GameRoomPlayer = typeof roomPlayersTable.$inferSelect;
