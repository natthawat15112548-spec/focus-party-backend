<?php

namespace app\controllers;

use Yii;
use app\models\User;
use yii\web\Response;

class AuthController extends ApiController
{
    /**
     * POST /api/auth/register
     */
    public function actionRegister()
    {
        Yii::$app->response->format = Response::FORMAT_JSON;

        $data = Yii::$app->request->bodyParams;

        $username = trim($data['username'] ?? '');
        $password = $data['password'] ?? '';
        $displayName = trim($data['display_name'] ?? '');

        $errors = [];

        if ($username === '') {
            $errors['username'][] = 'Username is required.';
        }

        if ($password === '') {
            $errors['password'][] = 'Password is required.';
        } elseif (strlen($password) < 8) {
            $errors['password'][] = 'Password must be at least 8 characters.';
        }

        if ($displayName === '') {
            $errors['display_name'][] = 'Display name is required.';
        }

        if (!empty($errors)) {
            Yii::$app->response->statusCode = 422;

            return [
                'message' => 'Validation failed.',
                'errors' => $errors,
            ];
        }

        if (User::find()->where(['username' => $username])->exists()) {
            Yii::$app->response->statusCode = 422;

            return [
                'message' => 'Username already exists.',
                'errors' => [
                    'username' => ['This username is already taken.'],
                ],
            ];
        }

        $user = new User();
        $user->username = $username;
        $user->display_name = $displayName;
        $user->setPassword($password);
        $user->generateAccessToken();
        $user->exp = 0;
        $user->created_at = time();
        $user->updated_at = time();

        if (!$user->save()) {
            Yii::$app->response->statusCode = 422;

            return [
                'message' => 'Registration failed.',
                'errors' => $user->getErrors(),
            ];
        }

        return [
            'data' => [
                'token' => $user->access_token,
                'user' => $user->toArray(),
            ],
        ];
    }

    /**
     * POST /api/auth/login
     */
    public function actionLogin()
    {
        Yii::$app->response->format = Response::FORMAT_JSON;

        $data = Yii::$app->request->bodyParams;

        $username = trim($data['username'] ?? '');
        $password = $data['password'] ?? '';

        $errors = [];

        if ($username === '') {
            $errors['username'][] = 'Username is required.';
        }

        if ($password === '') {
            $errors['password'][] = 'Password is required.';
        }

        if (!empty($errors)) {
            Yii::$app->response->statusCode = 422;

            return [
                'message' => 'Validation failed.',
                'errors' => $errors,
            ];
        }

        $user = User::findOne(['username' => $username]);

        if (!$user || !$user->validatePassword($password)) {
            Yii::$app->response->statusCode = 401;

            return [
                'message' => 'Invalid username or password.',
                'errors' => [],
            ];
        }

        // Reuse the existing token so logging in on another device
        // does not invalidate the session on the first device.
        if (empty($user->access_token)) {
            $user->generateAccessToken();
        }

        $user->updated_at = time();

        if (!$user->save(false)) {
            Yii::$app->response->statusCode = 500;

            return [
                'message' => 'Could not create access token.',
                'errors' => [],
            ];
        }

        return [
            'data' => [
                'token' => $user->access_token,
                'user' => $user->toArray(),
            ],
        ];
    }
}
