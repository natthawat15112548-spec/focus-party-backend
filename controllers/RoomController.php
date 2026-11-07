<?php

namespace app\controllers;

use Yii;
use app\models\User;
use yii\db\Query;
use yii\web\Response;
use yii\filters\auth\HttpBearerAuth;

class RoomController extends ApiController
{
    /**
     * ตรวจสอบ Bearer Token ก่อนเข้าใช้งาน API
     */
    public function behaviors()
    {
        $behaviors = parent::behaviors();

        $behaviors['authenticator'] = [
            'class' => HttpBearerAuth::class,
        ];

        return $behaviors;
    }

    /**
     * GET /api/rooms
     * แสดงรายการห้องทั้งหมด และกรองตาม status / topic
     */
    public function actionIndex()
    {
        Yii::$app->response->format = Response::FORMAT_JSON;

        $now = time();

        // อัปเดตห้องที่หมดเวลาเป็น finished
        Yii::$app->db->createCommand()->update(
            '{{%rooms}}',
            ['status' => 'finished'],
            ['and',
                ['status' => 'running'],
                ['<=', 'ends_at', $now],
            ]
        )->execute();

        $status = Yii::$app->request->get('status');
        $topic = Yii::$app->request->get('topic');

        $allowedStatuses = ['waiting', 'running', 'finished'];

        if ($status !== null && !in_array($status, $allowedStatuses, true)) {
            Yii::$app->response->statusCode = 422;

            return [
                'message' => 'สถานะห้องไม่ถูกต้อง',
            ];
        }

        $query = (new Query())
            ->select([
                'rooms.*',
                'host_username' => 'host.username',
                'host_display_name' => 'host.display_name',
                'host_avatar' => 'host.avatar',
                'host_exp' => 'host.exp',
                'member_count' => 'COUNT(DISTINCT room_members.id)',
            ])
            ->from('{{%rooms}} rooms')
            ->innerJoin('{{%users}} host', 'host.id = rooms.host_id')
            ->leftJoin(
                '{{%room_members}} room_members',
                'room_members.room_id = rooms.id AND room_members.status = :joined',
                [':joined' => 'joined']
            );

        if ($status !== null) {
            $query->andWhere(['rooms.status' => $status]);
        }

        if ($topic !== null && $topic !== '') {
            $query->andWhere(['rooms.subject_code' => $topic]);
        }

        $rooms = $query
            ->groupBy(['rooms.id', 'host.id'])
            ->orderBy(['rooms.created_at' => SORT_DESC])
            ->all();

        $result = [];

        foreach ($rooms as $room) {
            $avatar = $this->decodeAvatar($room['host_avatar']);

            $result[] = [
                'id' => (int)$room['id'],
                'host_id' => (int)$room['host_id'],
                'title' => $room['title'],
                'subject_code' => $room['subject_code'],
                'location' => $room['location'],
                'tree_type' => $room['tree_type'],
                'duration_minutes' => (int)$room['duration_minutes'],
                'max_members' => (int)$room['max_members'],
                'status' => $room['status'],
                'started_at' => $room['started_at'] !== null
                    ? (int)$room['started_at'] : null,
                'ends_at' => $room['ends_at'] !== null
                    ? (int)$room['ends_at'] : null,
                'boss_id' => $room['boss_id'] !== null
                    ? (int)$room['boss_id'] : null,
                'created_at' => (int)$room['created_at'],
                'member_count' => (int)$room['member_count'],
                'host' => [
                    'id' => (int)$room['host_id'],
                    'username' => $room['host_username'],
                    'display_name' => $room['host_display_name'],
                    'avatar' => $avatar,
                    'exp' => (int)$room['host_exp'],
                    'level' => (int)floor($room['host_exp'] / 100) + 1,
                ],
            ];
        }

        return [
            'data' => [
                'rooms' => $result,
                'server_time' => date(DATE_ATOM, $now),
            ],
        ];
    }

    /**
     * POST /api/rooms
     * สร้างห้องและเพิ่ม Host เป็นสมาชิกอัตโนมัติ
     */
    public function actionCreate()
    {
        Yii::$app->response->format = Response::FORMAT_JSON;

        $data = Yii::$app->request->bodyParams;
        $user = Yii::$app->user->identity;

        // ตรวจสอบผู้ใช้
        if ($user === null) {
            Yii::$app->response->statusCode = 401;

            return [
                'message' => 'ไม่พบข้อมูลผู้ใช้ กรุณาเข้าสู่ระบบใหม่',
            ];
        }

        $title = trim($data['title'] ?? '');
        $subjectCode = $data['subject_code'] ?? null;
        $location = trim((string)($data['location'] ?? ''));
        $location = $location === '' ? null : $location;
        $treeType = $data['tree_type'] ?? '';

        $duration = filter_var(
            $data['duration_minutes'] ?? null,
            FILTER_VALIDATE_INT
        );

        $maxMembers = filter_var(
            $data['max_members'] ?? null,
            FILTER_VALIDATE_INT
        );

        $bossId = $data['boss_id'] ?? null;

        // ตรวจสอบข้อมูล
        $errors = [];

        if ($title === '') {
            $errors['title'] = 'กรุณาระบุชื่อห้อง';
        }

        if (!in_array($treeType, ['cactus', 'sakura', 'mushroom'], true)) {
            $errors['tree_type'] = 'ประเภทต้นไม้ไม่ถูกต้อง';
        }

        if ($duration === false || $duration <= 0) {
            $errors['duration_minutes'] = 'ระยะเวลาต้องมากกว่า 0';
        }

        if ($maxMembers === false || $maxMembers < 1) {
            $errors['max_members'] = 'จำนวนสมาชิกต้องอย่างน้อย 1';
        }

        if ($subjectCode !== null) {
            $subjectCode = trim((string)$subjectCode);

            if ($subjectCode === '') {
                $subjectCode = null;
            }
        }

        if (!empty($errors)) {
            Yii::$app->response->statusCode = 422;

            return [
                'message' => 'ข้อมูลไม่ถูกต้อง',
                'errors' => $errors,
            ];
        }

        // ตรวจสอบ Level ของต้นไม้
        $requiredLevels = [
            'cactus' => 1,
            'sakura' => 3,
            'mushroom' => 5,
        ];

        $currentLevel = $user->getLevel();

        if ($currentLevel < $requiredLevels[$treeType]) {
            Yii::$app->response->statusCode = 422;

            return [
                'message' => 'Level ของคุณยังไม่ถึงเงื่อนไข',
                'errors' => [
                    'tree_type' => [
                        'required_level' => $requiredLevels[$treeType],
                        'current_level' => $currentLevel,
                    ],
                ],
            ];
        }

        // ตรวจสอบ Boss
        if ($bossId !== null && $bossId !== '') {
            $bossId = filter_var($bossId, FILTER_VALIDATE_INT);

            if (
                $bossId === false ||
                $bossId <= 0 ||
                !Yii::$app->db->createCommand(
                    'SELECT COUNT(*) FROM {{%bosses}} WHERE id = :id',
                    [':id' => $bossId]
                )->queryScalar()
            ) {
                Yii::$app->response->statusCode = 422;

                return [
                    'message' => 'ไม่พบ Boss ที่เลือก',
                    'errors' => [
                        'boss_id' => 'Boss ID ไม่ถูกต้อง',
                    ],
                ];
            }
        } else {
            $bossId = null;
        }

        $now = time();
        $transaction = Yii::$app->db->beginTransaction();

        try {
            // สร้างห้อง
            Yii::$app->db->createCommand()->insert('{{%rooms}}', [
                'host_id' => $user->id,
                'title' => $title,
                'subject_code' => $subjectCode,
                'location' => $location,
                'tree_type' => $treeType,
                'duration_minutes' => $duration,
                'max_members' => $maxMembers,
                'status' => 'waiting',
                'started_at' => null,
                'ends_at' => null,
                'boss_id' => $bossId,
                'created_at' => $now,
            ])->execute();

            $roomId = Yii::$app->db->getLastInsertID();

            // เพิ่ม Host เป็นสมาชิกห้อง
            Yii::$app->db->createCommand()->insert('{{%room_members}}', [
                'room_id' => $roomId,
                'user_id' => $user->id,
                'status' => 'joined',
                'focused_seconds' => 0,
                'joined_at' => $now,
                'left_at' => null,
                'claimed_at' => null,
            ])->execute();

            $transaction->commit();

            Yii::$app->response->statusCode = 201;

            return [
                'data' => [
                    'id' => (int)$roomId,
                    'host_id' => (int)$user->id,
                    'title' => $title,
                    'subject_code' => $subjectCode,
                    'location' => $location,
                    'tree_type' => $treeType,
                    'duration_minutes' => $duration,
                    'max_members' => $maxMembers,
                    'status' => 'waiting',
                    'started_at' => null,
                    'ends_at' => null,
                    'boss_id' => $bossId !== null ? (int)$bossId : null,
                    'member_count' => 1,
                    'server_time' => date(DATE_ATOM, $now),
                ],
            ];

        } catch (\Throwable $e) {
            if ($transaction->isActive) {
                $transaction->rollBack();
            }

            throw $e;
        }
    }


    /**
     * POST /api/rooms/{id}/join
     * เข้าร่วมห้องที่ยังอยู่ในสถานะ waiting
     */
    public function actionJoin($id)
    {
        Yii::$app->response->format = Response::FORMAT_JSON;

        $user = Yii::$app->user->identity;
        if ($user === null) {
            Yii::$app->response->statusCode = 401;
            return ['message' => 'กรุณาเข้าสู่ระบบ'];
        }

        $transaction = Yii::$app->db->beginTransaction();

        try {
            // Lock แถวห้อง ป้องกันการเข้าพร้อมกันจนเกินจำนวนสมาชิกที่กำหนด
            $room = Yii::$app->db->createCommand(
                'SELECT * FROM {{%rooms}} WHERE id = :id FOR UPDATE',
                [':id' => $id]
            )->queryOne();

            if (!$room) {
                $transaction->rollBack();
                Yii::$app->response->statusCode = 404;
                return ['message' => 'ไม่พบห้องที่ต้องการ'];
            }

            if ($room['status'] !== 'waiting') {
                $transaction->rollBack();
                Yii::$app->response->statusCode = 422;
                return ['message' => 'ห้องนี้ไม่ได้อยู่ในสถานะรอเข้าร่วม'];
            }

            // ตรวจสอบประวัติสมาชิก เพราะ room_members กำหนด unique(room_id, user_id)
            $existingMember = (new Query())
                ->from('{{%room_members}}')
                ->where(['room_id' => $id, 'user_id' => $user->id])
                ->one();

            if ($existingMember) {
                $transaction->rollBack();
                Yii::$app->response->statusCode = 422;
                return ['message' => 'คุณเป็นสมาชิกของห้องนี้อยู่แล้วหรือเคยเข้าร่วมห้องนี้แล้ว'];
            }

            $memberCount = (int) Yii::$app->db->createCommand(
                'SELECT COUNT(*) FROM {{%room_members}} WHERE room_id = :room_id AND status = :status',
                [':room_id' => $id, ':status' => 'joined']
            )->queryScalar();

            if ($memberCount >= (int)$room['max_members']) {
                $transaction->rollBack();
                Yii::$app->response->statusCode = 422;
                return ['message' => 'ห้องนี้เต็มแล้ว'];
            }

            $now = time();
            Yii::$app->db->createCommand()->insert('{{%room_members}}', [
                'room_id' => (int)$id,
                'user_id' => (int)$user->id,
                'status' => 'joined',
                'focused_seconds' => 0,
                'joined_at' => $now,
                'left_at' => null,
                'claimed_at' => null,
            ])->execute();

            $memberCount++;
            $transaction->commit();

            // ส่งข้อมูลห้องในรูปแบบเดียวกับ GET /api/rooms/{id}
            return $this->actionView($id);

        } catch (\Throwable $e) {
            if ($transaction->isActive) {
                $transaction->rollBack();
            }
            throw $e;
        }
    }



    /**
     * POST /api/rooms/{id}/start
     * เจ้าของห้องเริ่มกิจกรรมและกำหนดเวลาเริ่ม/สิ้นสุดจาก Server
     */
    public function actionStart($id)
    {
        Yii::$app->response->format = Response::FORMAT_JSON;

        $user = Yii::$app->user->identity;
        if ($user === null) {
            Yii::$app->response->statusCode = 401;
            return ['message' => 'กรุณาเข้าสู่ระบบ'];
        }

        $transaction = Yii::$app->db->beginTransaction();

        try {
            // Lock แถวห้อง ป้องกันการเริ่มห้องซ้ำในเวลาเดียวกัน
            $room = Yii::$app->db->createCommand(
                'SELECT * FROM {{%rooms}} WHERE id = :id FOR UPDATE',
                [':id' => $id]
            )->queryOne();

            if (!$room) {
                $transaction->rollBack();
                Yii::$app->response->statusCode = 404;
                return ['message' => 'ไม่พบห้องที่ต้องการ'];
            }

            // อนุญาตเฉพาะเจ้าของห้อง
            if ((int)$room['host_id'] !== (int)$user->id) {
                $transaction->rollBack();
                Yii::$app->response->statusCode = 403;
                return ['message' => 'เฉพาะเจ้าของห้องเท่านั้นที่เริ่มห้องได้'];
            }

            // เริ่มได้เฉพาะห้องที่กำลังรอ
            if ($room['status'] !== 'waiting') {
                $transaction->rollBack();
                Yii::$app->response->statusCode = 422;
                return ['message' => 'ห้องนี้ไม่อยู่ในสถานะที่สามารถเริ่มได้'];
            }

            $now = time();
            $durationSeconds = (int)$room['duration_minutes'] * 60;
            $endsAt = $now + $durationSeconds;

            Yii::$app->db->createCommand()->update(
                '{{%rooms}}',
                [
                    'status' => 'running',
                    'started_at' => $now,
                    'ends_at' => $endsAt,
                ],
                ['id' => (int)$id]
            )->execute();

            $memberCount = (int)Yii::$app->db->createCommand(
                'SELECT COUNT(*) FROM {{%room_members}} WHERE room_id = :room_id AND status = :status',
                [':room_id' => (int)$id, ':status' => 'joined']
            )->queryScalar();

            $transaction->commit();

            // ส่งข้อมูลห้องในรูปแบบเดียวกับ GET /api/rooms/{id}
            return $this->actionView($id);

        } catch (\Throwable $e) {
            if ($transaction->isActive) {
                $transaction->rollBack();
            }
            throw $e;
        }
    }

    /**
     * GET /api/rooms/{id}
     * ดูรายละเอียดห้องและสมาชิก
     */
    public function actionView($id)
    {
        Yii::$app->response->format = Response::FORMAT_JSON;

        $now = time();

        // ค้นหาห้องพร้อมข้อมูล Host
        $room = (new Query())
            ->select([
                'rooms.*',
                'host.username AS host_username',
                'host.display_name AS host_display_name',
                'host.avatar AS host_avatar',
                'host.exp AS host_exp',
            ])
            ->from('{{%rooms}} rooms')
            ->innerJoin('{{%users}} host', 'host.id = rooms.host_id')
            ->where(['rooms.id' => $id])
            ->one();

        if (!$room) {
            Yii::$app->response->statusCode = 404;

            return [
                'message' => 'ไม่พบห้องที่ต้องการ',
            ];
        }

        // เปลี่ยนสถานะเป็น finished เมื่อหมดเวลา
        if (
            $room['status'] === 'running' &&
            $room['ends_at'] !== null &&
            (int)$room['ends_at'] <= $now
        ) {
            Yii::$app->db->createCommand()->update(
                '{{%rooms}}',
                ['status' => 'finished'],
                ['id' => $id, 'status' => 'running']
            )->execute();

            $room['status'] = 'finished';
        }

        // ดึงสมาชิกและข้อมูลผู้ใช้
        $members = (new Query())
            ->select([
                'room_members.user_id',
                'room_members.status',
                'room_members.focused_seconds',
                'room_members.joined_at',
                'users.display_name',
                'users.avatar',
                'users.exp',
            ])
            ->from('{{%room_members}} room_members')
            ->innerJoin(
                '{{%users}} users',
                'users.id = room_members.user_id'
            )
            ->where(['room_members.room_id' => $id])
            ->orderBy(['room_members.joined_at' => SORT_ASC])
            ->all();

        $memberResult = [];
        $focusedSecondsTotal = 0;
        $startedMemberCount = 0;
        $memberCount = 0;

        foreach ($members as $member) {
            $exp = (int)$member['exp'];

            $avatar = $this->decodeAvatar($member['avatar']);

            if ($member['status'] === 'joined') {
                $memberCount++;
            }

            // นับสมาชิกที่เข้าห้องก่อนหรือในเวลาเริ่มกิจกรรม
            $joinedBeforeStart = (
                $room['started_at'] !== null &&
                (int)$member['joined_at'] <= (int)$room['started_at']
            );

            if ($joinedBeforeStart) {
                $startedMemberCount++;
                $memberFocusedSeconds = (int)$member['focused_seconds'];

                // สมาชิกที่ยังมีสถานะ joined คำนวณเวลาถึงเวลาสิ้นสุดหรือเวลาปัจจุบัน
                if (
                    $member['status'] === 'joined' &&
                    in_array($room['status'], ['running', 'finished'], true)
                ) {
                    $focusEnd = $room['ends_at'] !== null
                        ? min($now, (int)$room['ends_at'])
                        : $now;

                    $memberFocusedSeconds = max(
                        0,
                        $focusEnd - (int)$room['started_at']
                    );
                }

                $focusedSecondsTotal += $memberFocusedSeconds;
            }

            $memberResult[] = [
                'user_id' => (int)$member['user_id'],
                'display_name' => $member['display_name'],
                'avatar' => $avatar,
                'level' => (int)floor($exp / 100) + 1,
                'status' => $member['status'],
            ];
        }

        // คำนวณความคืบหน้าต้นไม้จากเวลาที่โฟกัสรวม
        $treeProgress = 0;
        $bloomed = false;

        if (
            $room['started_at'] !== null &&
            $startedMemberCount > 0
        ) {
            $targetSeconds =
                (int)$room['duration_minutes'] *
                60 *
                $startedMemberCount;

            if ($targetSeconds > 0) {
                $treeProgress = min(
                    100,
                    round(
                        ($focusedSecondsTotal / $targetSeconds) * 100,
                        2
                    )
                );

                $bloomed = (
                    $focusedSecondsTotal >= ($targetSeconds * 0.8)
                );
            }
        }

        // แปลง Avatar ของ Host ให้รองรับ JSON ที่ถูก Encode ซ้ำ
        $hostAvatar = $this->decodeAvatar($room['host_avatar']);

        return [
            'data' => [
                'id' => (int)$room['id'],
                'host_id' => (int)$room['host_id'],
                'title' => $room['title'],
                'subject_code' => $room['subject_code'],
                'location' => $room['location'],
                'tree_type' => $room['tree_type'],
                'duration_minutes' => (int)$room['duration_minutes'],
                'max_members' => (int)$room['max_members'],
                'status' => $room['status'],
                'started_at' => $room['started_at'] !== null
                    ? (int)$room['started_at']
                    : null,
                'ends_at' => $room['ends_at'] !== null
                    ? (int)$room['ends_at']
                    : null,
                'boss_id' => $room['boss_id'] !== null
                    ? (int)$room['boss_id']
                    : null,
                'created_at' => (int)$room['created_at'],
                'host' => [
                    'id' => (int)$room['host_id'],
                    'username' => $room['host_username'],
                    'display_name' => $room['host_display_name'],
                    'avatar' => $hostAvatar,
                    'exp' => (int)$room['host_exp'],
                    'level' => (int)floor($room['host_exp'] / 100) + 1,
                ],
                'members' => $memberResult,
                'member_count' => $memberCount,
                'server_time' => date(DATE_ATOM, $now),
                'tree_progress' => $treeProgress,
                'bloomed' => $bloomed,
            ],
        ];
    }


    /**
     * POST /api/rooms/{id}/leave
     * สมาชิกออกจากห้องระหว่างกำลังโฟกัส และรับ EXP ตามเวลาที่ใช้จริง
     */
    public function actionLeave($id)
    {
        Yii::$app->response->format = Response::FORMAT_JSON;

        $user = Yii::$app->user->identity;
        if ($user === null) {
            Yii::$app->response->statusCode = 401;
            return ['message' => 'กรุณาเข้าสู่ระบบ'];
        }

        $transaction = Yii::$app->db->beginTransaction();

        try {
            // Lock ห้องและข้อมูลสมาชิกเพื่อป้องกันการออกซ้ำ/คำนวณซ้ำ
            $room = Yii::$app->db->createCommand(
                'SELECT * FROM {{%rooms}} WHERE id = :id FOR UPDATE',
                [':id' => $id]
            )->queryOne();

            if (!$room) {
                $transaction->rollBack();
                Yii::$app->response->statusCode = 404;
                return ['message' => 'ไม่พบห้องที่ต้องการ'];
            }

            $member = Yii::$app->db->createCommand(
                'SELECT * FROM {{%room_members}} WHERE room_id = :room_id AND user_id = :user_id FOR UPDATE',
                [':room_id' => (int)$id, ':user_id' => (int)$user->id]
            )->queryOne();

            if (!$member || $member['status'] !== 'joined') {
                $transaction->rollBack();
                Yii::$app->response->statusCode = 422;
                return ['message' => 'คุณไม่ได้เป็นสมาชิกที่กำลังอยู่ในห้องนี้'];
            }

            // หากหมดเวลาแล้ว ให้ปิดห้องและใช้ Claim แทน Leave
            $now = time();
            if ($room['status'] === 'running' && $room['ends_at'] !== null && (int)$room['ends_at'] <= $now) {
                Yii::$app->db->createCommand()->update(
                    '{{%rooms}}',
                    ['status' => 'finished'],
                    ['id' => (int)$id, 'status' => 'running']
                )->execute();

                $transaction->commit();
                Yii::$app->response->statusCode = 422;
                return [
                    'message' => 'ห้องหมดเวลาแล้ว กรุณาใช้การ Claim เพื่อรับรางวัล',
                    'data' => [
                        'room_id' => (int)$id,
                        'status' => 'finished',
                        'server_time' => date(DATE_ATOM, $now),
                    ],
                ];
            }

           // ออกจากห้องก่อนเริ่ม: ลบข้อมูลสมาชิกโดยไม่ให้ EXP
            if ($room['status'] === 'waiting') {
                Yii::$app->db->createCommand()->delete(
                    '{{%room_members}}',
                    ['id' => (int)$member['id']]
                )->execute();

                $transaction->commit();

                return [
                    'data' => [
                        'room' => null,
                        'exp_gained' => 0,
                        'user' => $this->getUserData((int)$user->id),
                    ],
                ];
            }

            if ($room['status'] !== 'running' || $room['started_at'] === null) {
                $transaction->rollBack();
                Yii::$app->response->statusCode = 422;
                return ['message' => 'ไม่สามารถออกจากห้องในสถานะปัจจุบันได้'];
            }

            // คำนวณเวลาจริงจากเวลาเริ่มห้องถึงเวลาที่สมาชิกออก
            $focusStart = max((int)$room['started_at'], (int)$member['joined_at']);
            $focusEnd = $room['ends_at'] !== null
                ? min($now, (int)$room['ends_at'])
                : $now;
            $focusedSeconds = max(0, $focusEnd - $focusStart);
            $focusMinutes = (int)floor($focusedSeconds / 60);

            // หากออกก่อนผ่านครึ่งหนึ่งของเวลาห้อง ให้หัก EXP 2 คะแนน
            $halfwayAt = (int)$room['started_at']
                + (int)$room['duration_minutes'] * 60 / 2;
            $leftBeforeHalfway = $now < $halfwayAt;
            $requestedExpChange = $focusMinutes - ($leftBeforeHalfway ? 2 : 0);

            // EXP ต้องไม่ติดลบ จึงจำกัดยอดคงเหลือไว้ที่ 0
            $currentExp = (int)Yii::$app->db->createCommand(
                'SELECT exp FROM {{%users}} WHERE id = :id FOR UPDATE',
                [':id' => (int)$user->id]
            )->queryScalar();
            $newExp = max(0, $currentExp + $requestedExpChange);
            $expGained = $newExp - $currentExp;

            Yii::$app->db->createCommand()->update(
                '{{%room_members}}',
                [
                    'status' => 'left',
                    'focused_seconds' => $focusedSeconds,
                    'left_at' => $now,
                ],
                ['id' => (int)$member['id']]
            )->execute();

            // อัปเดต EXP หลังคำนวณโบนัส/ค่าปรับแล้ว
            if ($expGained !== 0) {
                Yii::$app->db->createCommand()->update(
                    '{{%users}}',
                    ['exp' => $newExp],
                    ['id' => (int)$user->id]
                )->execute();
            }

            // ลด HP ของ Boss ตามจำนวนนาทีที่โฟกัส
            $bossDamage = 0;
            $bossHp = null;
            $bossDefeated = false;
            if ($room['boss_id'] !== null && $focusMinutes > 0) {
                $boss = Yii::$app->db->createCommand(
                    'SELECT * FROM {{%bosses}} WHERE id = :id FOR UPDATE',
                    [':id' => (int)$room['boss_id']]
                )->queryOne();

                if ($boss) {
                    $bossDamage = min($focusMinutes, (int)$boss['current_hp']);
                    $bossHp = max(0, (int)$boss['current_hp'] - $focusMinutes);
                    $bossDefeated = ($bossHp <= 0);

                    $bossUpdate = ['current_hp' => $bossHp];
                    if ($bossDefeated && $boss['defeated_at'] === null) {
                        $bossUpdate['defeated_at'] = $now;
                    }

                    Yii::$app->db->createCommand()->update(
                        '{{%bosses}}',
                        $bossUpdate,
                        ['id' => (int)$room['boss_id']]
                    )->execute();
                }
            }

            $memberCount = (int)Yii::$app->db->createCommand(
                'SELECT COUNT(*) FROM {{%room_members}} WHERE room_id = :room_id AND status = :status',
                [':room_id' => (int)$id, ':status' => 'joined']
            )->queryScalar();

            $transaction->commit();

            $roomDetail = $this->actionView($id);
            return [
                'data' => [
                    'room' => $roomDetail['data'],
                    'exp_gained' => $expGained,
                    'boss_damage' => $bossDamage,
                    'boss_hp' => $bossHp,
                    'boss_defeated' => $bossDefeated,
                    'user' => $this->getUserData((int)$user->id),
                ],
            ];

        } catch (\Throwable $e) {
            if ($transaction->isActive) {
                $transaction->rollBack();
            }
            throw $e;
        }
    }


    /**
     * POST /api/rooms/{id}/claim
     * สมาชิกรับ EXP และโบนัสหลังห้องหมดเวลา ภายใน 10 นาที
     */
    public function actionClaim($id)
    {
        Yii::$app->response->format = Response::FORMAT_JSON;

        $user = Yii::$app->user->identity;
        if ($user === null) {
            Yii::$app->response->statusCode = 401;
            return ['message' => 'กรุณาเข้าสู่ระบบ'];
        }

        $transaction = Yii::$app->db->beginTransaction();

        try {
            $room = Yii::$app->db->createCommand(
                'SELECT * FROM {{%rooms}} WHERE id = :id FOR UPDATE',
                [':id' => $id]
            )->queryOne();

            if (!$room) {
                $transaction->rollBack();
                Yii::$app->response->statusCode = 404;
                return ['message' => 'ไม่พบห้องที่ต้องการ'];
            }

            $member = Yii::$app->db->createCommand(
                'SELECT * FROM {{%room_members}} WHERE room_id = :room_id AND user_id = :user_id FOR UPDATE',
                [':room_id' => (int)$id, ':user_id' => (int)$user->id]
            )->queryOne();

            if (!$member || $member['status'] !== 'joined') {
                $transaction->rollBack();
                Yii::$app->response->statusCode = 422;
                return ['message' => 'คุณไม่มีสิทธิ์รับรางวัลจากห้องนี้ หรือรับรางวัลไปแล้ว'];
            }

            $now = time();
            if ($room['status'] === 'running' && $room['ends_at'] !== null && (int)$room['ends_at'] <= $now) {
                Yii::$app->db->createCommand()->update(
                    '{{%rooms}}',
                    ['status' => 'finished'],
                    ['id' => (int)$id, 'status' => 'running']
                )->execute();
                $room['status'] = 'finished';
            }

            if ($room['status'] !== 'finished' || $room['ends_at'] === null || $room['started_at'] === null) {
                $transaction->rollBack();
                Yii::$app->response->statusCode = 422;
                return ['message' => 'ห้องยังไม่จบ ไม่สามารถรับรางวัลได้'];
            }

            $claimDeadline = (int)$room['ends_at'] + 600;
            if ($now > $claimDeadline) {
                $transaction->rollBack();
                Yii::$app->response->statusCode = 422;
                return [
                    'message' => 'หมดเวลารับรางวัลแล้ว ต้องรับภายใน 10 นาทีหลังจบห้อง',
                    'data' => [
                        'room_id' => (int)$id,
                        'claim_deadline' => date(DATE_ATOM, $claimDeadline),
                        'server_time' => date(DATE_ATOM, $now),
                    ],
                ];
            }

            $durationMinutes = (int)$room['duration_minutes'];
            $focusedSeconds = $durationMinutes * 60;
            $expGained = $durationMinutes + 10;

            Yii::$app->db->createCommand()->update(
                '{{%room_members}}',
                [
                    'status' => 'completed',
                    'focused_seconds' => $focusedSeconds,
                    'claimed_at' => $now,
                ],
                ['id' => (int)$member['id']]
            )->execute();

            Yii::$app->db->createCommand()->update(
                '{{%users}}',
                ['exp' => new \yii\db\Expression('exp + :amount', [':amount' => $expGained])],
                ['id' => (int)$user->id]
            )->execute();

            $bossDamage = 0;
            $bossHp = null;
            $bossDefeated = false;
            if ($room['boss_id'] !== null && $durationMinutes > 0) {
                $boss = Yii::$app->db->createCommand(
                    'SELECT * FROM {{%bosses}} WHERE id = :id FOR UPDATE',
                    [':id' => (int)$room['boss_id']]
                )->queryOne();

                if ($boss) {
                    $bossDamage = min($durationMinutes, (int)$boss['current_hp']);
                    $bossHp = max(0, (int)$boss['current_hp'] - $durationMinutes);
                    $bossDefeated = ($bossHp <= 0);
                    $bossUpdate = ['current_hp' => $bossHp];
                    if ($bossDefeated && $boss['defeated_at'] === null) {
                        $bossUpdate['defeated_at'] = $now;
                    }
                    Yii::$app->db->createCommand()->update(
                        '{{%bosses}}',
                        $bossUpdate,
                        ['id' => (int)$room['boss_id']]
                    )->execute();
                }
            }

            $memberCount = (int)Yii::$app->db->createCommand(
                'SELECT COUNT(*) FROM {{%room_members}} WHERE room_id = :room_id AND status = :status',
                [':room_id' => (int)$id, ':status' => 'joined']
            )->queryScalar();

            $transaction->commit();

            $roomDetail = $this->actionView($id);
            return [
                'data' => [
                    'room' => $roomDetail['data'],
                    'exp_gained' => $expGained,
                    'boss_damage' => $bossDamage,
                    'boss_hp' => $bossHp,
                    'boss_defeated' => $bossDefeated,
                    'user' => $this->getUserData((int)$user->id),
                ],
            ];
        } catch (\Throwable $e) {
            if ($transaction->isActive) {
                $transaction->rollBack();
            }
            throw $e;
        }
    }


    /**
     * แปลง Avatar จาก JSON ให้เป็น Array
     * รองรับทั้ง JSON ปกติและ JSON ที่ถูก Encode ซ้ำหนึ่งชั้น
     */
    private function decodeAvatar($avatar)
    {
        if (!is_string($avatar) || $avatar === '') {
            return $avatar;
        }

        $decoded = json_decode($avatar, true);

        if (json_last_error() !== JSON_ERROR_NONE) {
            return $avatar;
        }

        // กรณี JSON ถูก Encode ซ้ำ: Decode อีกครั้งเมื่อผลลัพธ์ยังเป็น String
        if (is_string($decoded)) {
            $decodedAgain = json_decode($decoded, true);

            if (json_last_error() === JSON_ERROR_NONE) {
                return $decodedAgain;
            }
        }

        return $decoded;
    }

    /**
     * ดึงข้อมูลผู้ใช้ล่าสุดหลังมีการเปลี่ยนแปลง EXP
     */
    private function getUserData(int $userId): array
    {
        $user = User::findOne($userId);

        return $user ? $user->toArray() : [];
    }

}
