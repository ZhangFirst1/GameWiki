-- 可选：只在空的本地开发数据库中运行，只创建文档元数据，不创建文件。
BEGIN;

DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM games) THEN
        RAISE EXCEPTION 'Demo data requires an empty games table';
    END IF;
END $$;

WITH new_game AS (
    INSERT INTO games (name, description)
    VALUES ('星际拓荒', '收录太阳系探索与游戏机制相关资料。')
    RETURNING id
)
INSERT INTO documents (game_id, original_name, storage_key, size_bytes)
SELECT id, '木炉星.md', 'demo/timber-hearth.md', 120 FROM new_game;

WITH new_game AS (
    INSERT INTO games (name, description)
    VALUES ('空洞骑士', '收录圣巢地图、角色与探索攻略。')
    RETURNING id
)
INSERT INTO documents (game_id, original_name, storage_key, size_bytes)
SELECT id, '圣巢地图.txt', 'demo/hallownest.txt', 240 FROM new_game;

COMMIT;
