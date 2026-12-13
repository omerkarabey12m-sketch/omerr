export type Room = {
  id: string;
  code: string;
  status: "lobby" | "playing" | "finished";
  total_rounds: number;
  current_round_number: number;
  reveal_mode: "first_correct_ends_round" | "all_players_end_round";
  starting_budget: number;
  wrong_guess_penalty: number;
};

export type Player = {
  id: string;
  room_id: string;
  auth_uid: string;
  nickname: string;
  is_host: boolean;
  is_ready: boolean;
  total_score: number;
};

export type RoundRow = {
  id: string;
  room_id: string;
  round_number: number;
  character_id: string;
  status: "active" | "revealed";
  started_at: string;
  revealed_at: string | null;
};

export type RoundPlayer = {
  round_id: string;
  player_id: string;
  balance: number;
  is_finished: boolean;
  result: "correct" | "passed" | null;
  score_earned: number;
};

export type HintPrice = {
  id: string;
  character_id: string;
  price: number;
  order_index: number;
};

export type Hint = HintPrice & { text: string };

export type Purchase = {
  id: string;
  round_id: string;
  player_id: string;
  hint_id: string;
  price: number;
};

export type GuessFeedRow = {
  id: string;
  round_id: string;
  player_id: string;
  nickname: string;
  is_correct: boolean;
  created_at: string;
};

export type Category = {
  id: string;
  name: string;
};

export type Character = {
  id: string;
  category_id: string;
  name: string;
  image_url: string | null;
  is_active: boolean;
  tier: string;
};
