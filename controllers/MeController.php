<?php

namespace app\controllers;

use Yii;
use yii\db\Query;
use yii\filters\auth\HttpBearerAuth;
use yii\web\Response;

class MeController extends ApiController
{
    public function behaviors()
    {
        $behaviors = parent::behaviors();

        $behaviors['authenticator'] = [
            'class' => HttpBearerAuth::class,
        ];

        return $behaviors;
    }

    // GET /api/me
    public function actionIndex()
    {
        return [
            'data' => Yii::$app->user->identity,
        ];
    }

    // PUT /api/me/avatar
    public function actionAvatar()
    {
        Yii::$app->response->format = Response::FORMAT_JSON;

        $data = Yii::$app->request->bodyParams;
        $avatar = $data['avatar'] ?? null;

        if (!is_array($avatar) || empty($avatar)) {
            Yii::$app->response->statusCode = 422;

            return [
                'message' => 'Avatar must be a non-empty object.',
                'errors' => [
                    'avatar' => ['Invalid avatar data.'],
                ],
            ];
        }

        $user = Yii::$app->user->identity;
        $user->avatar = json_encode(
            $avatar,
            JSON_UNESCAPED_UNICODE
        );

        $user->updated_at = time();

        if (!$user->save(false)) {
            Yii::$app->response->statusCode = 500;

            return [
                'message' => 'Could not update avatar.',
                'errors' => [],
            ];
        }

        return [
            'data' => [
                'avatar' => $avatar,
            ],
        ];
    }

    // GET /api/me/garden
    public function actionGarden()
    {
        $userId = Yii::$app->user->id;
        $now = time();

        // Include members who are currently in a room, completed a room,
        // or left after the room started. A user who left while waiting
        // did not participate in a focus session and is excluded.
        $memberships = (new Query())
            ->select([
                'room_members.room_id',
                'room_members.status AS member_status',
                'room_members.focused_seconds',
                'room_members.joined_at',
                'rooms.title',
                'rooms.tree_type',
                'rooms.duration_minutes',
                'rooms.status AS room_status',
                'rooms.started_at',
                'rooms.ends_at',
            ])
            ->from('{{%room_members}}')
            ->innerJoin(
                '{{%rooms}}',
                'rooms.id = room_members.room_id'
            )
            ->where(['room_members.user_id' => $userId])
            ->andWhere([
                'IN',
                'room_members.status',
                ['joined', 'left', 'completed'],
            ])
            ->orderBy(['rooms.id' => SORT_DESC])
            ->all();

        $garden = [];

        foreach ($memberships as $membership) {
            $roomId = (int) $membership['room_id'];
            $startedAt = $membership['started_at'] !== null
                ? (int) $membership['started_at']
                : null;
            $endsAt = $membership['ends_at'] !== null
                ? (int) $membership['ends_at']
                : null;
            $durationMinutes = (int) $membership['duration_minutes'];

            // A room that has not started has no garden progress yet.
            $treeProgress = 0;
            $bloomed = false;

            if ($startedAt !== null && $endsAt !== null && $durationMinutes > 0) {
                // Count members who were present when the host started the room.
                $startedMemberCount = (new Query())
                    ->from('{{%room_members}}')
                    ->where(['room_id' => $roomId])
                    ->andWhere(['<=', 'joined_at', $startedAt])
                    ->count();

                $startedMemberCount = (int) $startedMemberCount;

                if ($startedMemberCount > 0) {
                    // Sum saved focus time for members who already left/completed.
                    // Only count members from this room.
                    $savedFocusSeconds = (new Query())
                        ->from('{{%room_members}}')
                        ->where(['room_id' => $roomId])
                        ->andWhere(['IN', 'status', ['left', 'completed']])
                        ->sum('focused_seconds');

                    $totalFocusedSeconds = (int) ($savedFocusSeconds ?? 0);

                    // Add live elapsed focus time for members still joined.
                    $joinedMembers = (new Query())
                        ->select(['joined_at'])
                        ->from('{{%room_members}}')
                        ->where(['room_id' => $roomId])
                        ->andWhere(['status' => 'joined'])
                        ->all();

                    $focusEnd = min($now, $endsAt);

                    foreach ($joinedMembers as $joinedMember) {
                        $memberJoinedAt = (int) $joinedMember['joined_at'];
                        $focusStart = max($startedAt, $memberJoinedAt);

                        if ($focusEnd > $focusStart) {
                            $totalFocusedSeconds += ($focusEnd - $focusStart);
                        }
                    }

                    $targetSeconds = $durationMinutes * 60 * $startedMemberCount;

                    if ($targetSeconds > 0) {
                        // Match the two-decimal progress format used by Room API.
                        $treeProgress = min(
                            100,
                            round(($totalFocusedSeconds / $targetSeconds) * 100, 2)
                        );
                    }

                    // Blooming is based on actual accumulated focus time.
                    $bloomed = $totalFocusedSeconds >= ($targetSeconds * 0.8);
                }
            }

            $garden[] = [
                'room_id' => $roomId,
                'title' => $membership['title'],
                'tree_type' => $membership['tree_type'],
                'tree_progress' => $treeProgress,
                'bloomed' => $bloomed,
                'finished_at' => $endsAt,
            ];
        }

        return [
            'data' => $garden,
        ];
    }
}
