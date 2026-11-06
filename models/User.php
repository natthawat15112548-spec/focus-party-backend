<?php

namespace app\models;

use Yii;
use yii\db\ActiveRecord;
use yii\web\IdentityInterface;

class User extends ActiveRecord implements IdentityInterface
{
    public static function tableName()
    {
        return '{{%users}}';
    }

    public function init()
    {
        parent::init();

        if ($this->isNewRecord && $this->role === null) {
            $this->role = 'student';
        }
    }

    public function rules()
    {
        return [
            [['username', 'password_hash', 'access_token', 'display_name'], 'required'],
            [['exp', 'created_at', 'updated_at'], 'integer'],
            [['avatar'], 'safe'],
            [['username', 'access_token'], 'unique'],
            [['username'], 'string', 'max' => 50],
            [['display_name'], 'string', 'max' => 100],
            [['role'], 'string', 'max' => 20],
            [['role'], 'in', 'range' => ['student', 'admin']],
        ];
    }

    public static function findIdentity($id)
    {
        return static::findOne(['id' => $id]);
    }

    public static function findIdentityByAccessToken($token, $type = null)
    {
        return static::findOne(['access_token' => $token]);
    }

    public function getId()
    {
        return $this->id;
    }

    public function getAuthKey()
    {
        return $this->access_token;
    }

    public function validateAuthKey($authKey)
    {
        return $this->access_token === $authKey;
    }

    public function validatePassword($password)
    {
        return Yii::$app->security->validatePassword(
            $password,
            $this->password_hash
        );
    }

    public function setPassword($password)
    {
        $this->password_hash = Yii::$app->security
            ->generatePasswordHash($password);
    }

    public function generateAccessToken()
    {
        $this->access_token = Yii::$app->security
            ->generateRandomString(64);
    }

    /**
     * ตรวจสอบว่าผู้ใช้เป็น Admin หรือไม่
     */
    public function isAdmin(): bool
    {
        return $this->role === 'admin';
    }

    public function getLevel()
    {
        return (int) floor($this->exp / 100) + 1;
    }

    /**
     * ต้นไม้ที่ปลดล็อกตาม Level ปัจจุบัน
     */
    public function getUnlockedTrees(): array
    {
        $level = $this->getLevel();
        $trees = ['cactus'];

        if ($level >= 3) {
            $trees[] = 'sakura';
        }

        if ($level >= 5) {
            $trees[] = 'mushroom';
        }

        return $trees;
    }

    /**
     * รูปแบบข้อมูลผู้ใช้มาตรฐานสำหรับทุก API
     */
    public function fields()
    {
        return [
            'id' => function ($model) {
                return (int) $model->id;
            },
            'username',
            'display_name',
            'avatar' => function ($model) {
                $avatar = $model->avatar;

                if (is_string($avatar)) {
                    $decoded = json_decode($avatar, true);
                    return $decoded !== null ? $decoded : $avatar;
                }

                return $avatar;
            },
            'exp' => function ($model) {
                return (int) $model->exp;
            },
            'level' => function ($model) {
                return $model->getLevel();
            },
            'unlocked_trees' => function ($model) {
                return $model->getUnlockedTrees();
            },
        ];
    }
}
