CREATE TABLE games (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    name TEXT NOT NULL CHECK (btrim(name) <> ''),
    description TEXT NOT NULL DEFAULT ''
);

CREATE TABLE documents (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    game_id INTEGER NOT NULL,
    original_name TEXT NOT NULL CHECK (btrim(original_name) <> ''),
    storage_key TEXT NOT NULL UNIQUE CHECK (btrim(storage_key) <> ''),
    size_bytes BIGINT NOT NULL CHECK (size_bytes BETWEEN 0 AND 9007199254740991),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT documents_game_id_fkey
        FOREIGN KEY (game_id) REFERENCES games (id) ON DELETE RESTRICT
);

-- 同时支持按知识库过滤和按 ID 返回文档。
CREATE INDEX documents_game_id_id_idx ON documents (game_id, id);
