<?php

namespace app\controllers;

use Yii;
use yii\filters\Cors;
use yii\web\Controller;
use yii\web\Response;

class ApiController extends Controller
{
    /**
     * API ไม่ใช้ CSRF Token แบบฟอร์มเว็บ
     * การป้องกัน API จะใช้ Bearer Token ในขั้นตอน Authentication
     */
    public $enableCsrfValidation = false;

    /**
     * Configure CORS
     */
    public function behaviors()
    {
        $behaviors = parent::behaviors();

        $behaviors['corsFilter'] = [
            'class' => Cors::class,
            'cors' => [
                'Origin' => [
                    'http://localhost:5173',
                ],

                'Access-Control-Request-Method' => [
                    'GET',
                    'POST',
                    'PUT',
                    'PATCH',
                    'DELETE',
                    'OPTIONS',
                ],

                'Access-Control-Request-Headers' => [
                    'Content-Type',
                    'Authorization',
                    'X-Requested-With',
                ],

                'Access-Control-Max-Age' => 86400,
            ],
        ];

        return $behaviors;
    }

    /**
     * GET /api/test
     *
     * API health check
     */
    public function actionTest()
    {
        Yii::$app->response->format = Response::FORMAT_JSON;

        return [
            'data' => [
                'message' => 'Focus Party API is running!',
                'application' => 'Focus Party',
                'version' => '1.0.0',
                'server_time' => date(DATE_ATOM),
            ],
        ];
    }
}