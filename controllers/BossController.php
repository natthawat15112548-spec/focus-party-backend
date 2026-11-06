<?php

namespace app\controllers;

use Yii;
use yii\db\Query;
use yii\web\ForbiddenHttpException;
use yii\web\NotFoundHttpException;
use yii\filters\auth\HttpBearerAuth;

class BossController extends ApiController
{
    public function behaviors()
    {
        $behaviors = parent::behaviors();

        $behaviors['authenticator'] = [
            'class' => HttpBearerAuth::class,
        ];

        return $behaviors;
    }

    /**
     * GET /api/bosses
     * แสดงรายการ Boss ทั้งหมด
     */
    public function actionIndex()
    {
        $bosses = (new Query())
            ->select([
                'id',
                'name',
                'subject_code',
                'max_hp',
                'current_hp',
                'created_by',
                'defeated_at',
            ])
            ->from('{{%bosses}}')
            ->orderBy(['id' => SORT_ASC])
            ->all();

        return [
            'data' => [
                'bosses' => $bosses,
                'server_time' => date('c'),
            ],
        ];
    }

    /**
     * POST /api/bosses
     * สร้าง Boss ใหม่ (Admin เท่านั้น)
     */
    public function actionCreate()
    {
        $user = Yii::$app->user->identity;

        if ($user === null || !$user->isAdmin()) {
            throw new ForbiddenHttpException(
                'เฉพาะ Admin เท่านั้นที่สามารถสร้าง Boss ได้'
            );
        }

        $body = Yii::$app->request->bodyParams;

        $name = isset($body['name']) ? trim((string) $body['name']) : '';
        $subjectCode = isset($body['subject_code']) ? trim((string) $body['subject_code']) : '';
        $maxHp = isset($body['max_hp']) ? filter_var($body['max_hp'], FILTER_VALIDATE_INT) : false;

        $errors = [];

        if ($name === '') {
            $errors['name'] = 'กรุณาระบุชื่อ Boss';
        }

        if ($subjectCode === '') {
            $errors['subject_code'] = 'กรุณาระบุรหัสวิชา';
        }

        if ($maxHp === false || $maxHp < 1) {
            $errors['max_hp'] = 'max_hp ต้องเป็นจำนวนเต็มตั้งแต่ 1 ขึ้นไป';
        }

        if (!empty($errors)) {
            Yii::$app->response->statusCode = 422;

            return [
                'message' => 'ข้อมูลไม่ถูกต้อง',
                'errors' => $errors,
            ];
        }

        $now = time();

        $transaction = Yii::$app->db->beginTransaction();

        try {
            Yii::$app->db->createCommand()->insert('{{%bosses}}', [
                'name' => $name,
                'subject_code' => $subjectCode,
                'max_hp' => $maxHp,
                'current_hp' => $maxHp,
                'created_by' => $user->id,
                'defeated_at' => null,
            ])->execute();

            $bossId = Yii::$app->db->getLastInsertID();

            $transaction->commit();

            $boss = (new Query())
                ->select([
                    'id',
                    'name',
                    'subject_code',
                    'max_hp',
                    'current_hp',
                    'created_by',
                    'defeated_at',
                ])
                ->from('{{%bosses}}')
                ->where(['id' => $bossId])
                ->one();

            Yii::$app->response->statusCode = 201;

            return [
                'data' => [
                    'boss' => $boss,
                    'server_time' => date('c', $now),
                ],
            ];
        } catch (\Throwable $e) {
            if ($transaction->isActive) {
                $transaction->rollBack();
            }

            Yii::error($e->getMessage(), __METHOD__);
            throw $e;
        }
    }

    /**
     * GET /api/bosses/{id}
     * ดูรายละเอียด Boss
     */
    public function actionView($id)
    {
        $boss = (new Query())
            ->select([
                'id',
                'name',
                'subject_code',
                'max_hp',
                'current_hp',
                'created_by',
                'defeated_at',
            ])
            ->from('{{%bosses}}')
            ->where(['id' => (int) $id])
            ->one();

        if ($boss === false) {
            throw new NotFoundHttpException('ไม่พบ Boss ที่ต้องการ');
        }

        return [
            'data' => [
                'boss' => $boss,
                'server_time' => date('c'),
            ],
        ];
    }
}
