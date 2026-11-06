<?php

require dirname(__DIR__) . '/vendor/autoload.php';

if (class_exists(\Dotenv\Dotenv::class)) {
    $dotenv = \Dotenv\Dotenv::createImmutable(dirname(__DIR__));
    $dotenv->safeLoad();
}

$params = require __DIR__ . '/params.php';
$db = require __DIR__ . '/db.php';

$config = [
    'id' => 'focus-party',
    'name' => 'Focus Party',
    'basePath' => dirname(__DIR__),
    'timeZone' => 'Asia/Bangkok',

    'bootstrap' => ['log'],

    'container' => [
        'singletons' => [
            \yii\mail\MailerInterface::class => [
                'class' => \yii\symfonymailer\Mailer::class,
                'useFileTransport' => true,
                'viewPath' => '@app/mail',
            ],
        ],
    ],

    'aliases' => [
        '@bower' => '@vendor/bower-asset',
        '@npm' => '@vendor/npm-asset',
    ],

    'components' => [

        // Request configuration
        'request' => [
            'cookieValidationKey' => $_ENV['COOKIE_VALIDATION_KEY']
                ?? throw new \RuntimeException('COOKIE_VALIDATION_KEY is missing'),
            'parsers' => [
                'application/json' => \yii\web\JsonParser::class,
            ],
        ],

        // Response configuration
        'response' => [
            'format' => \yii\web\Response::FORMAT_JSON,
            'charset' => 'UTF-8',
        ],

        // URL configuration
        'urlManager' => [
            'enablePrettyUrl' => true,
            'showScriptName' => false,
            'enableStrictParsing' => true,

            'rules' => [

                // API test
                'GET api/test' => 'api/test',
                'OPTIONS api/test' => 'api/test',

                // Rooms API
                'GET api/rooms' => 'room/index',
                'POST api/rooms' => 'room/create',
                'GET api/rooms/<id:\d+>' => 'room/view',
                'POST api/rooms/<id:\d+>/join' => 'room/join',
                'POST api/rooms/<id:\d+>/start' => 'room/start',
                'POST api/rooms/<id:\d+>/leave' => 'room/leave',
                'POST api/rooms/<id:\d+>/claim' => 'room/claim',

                // Boss API
                'GET api/bosses' => 'boss/index',
                'POST api/bosses' => 'boss/create',
                'GET api/bosses/<id:\d+>' => 'boss/view',

                // GET nested actions
                'GET api/<controller:[\w-]+>/<action:[\w-]+>' => '<controller>/<action>',
                

                // GET collection
                'GET api/<controller:[\w-]+>' => '<controller>/index',

                // POST collection
                'POST api/<controller:[\w-]+>' => '<controller>/create',

                // GET individual resource
                'GET api/<controller:[\w-]+>/<id:\d+>' => '<controller>/view',

                // POST resource actions
                'POST api/<controller:[\w-]+>/<id:\d+>/<action:[\w-]+>' => '<controller>/<action>',

                // POST actions without resource ID
                'POST api/<controller:[\w-]+>/<action:[\w-]+>' => '<controller>/<action>',

                // PUT actions
                'PUT api/<controller:[\w-]+>/<action:[\w-]+>' => '<controller>/<action>',

                // OPTIONS / CORS preflight
                'OPTIONS api/<controller:[\w-]+>' => '<controller>/index',
                'OPTIONS api/<controller:[\w-]+>/<action:[\w-]+>' => '<controller>/<action>',
                'OPTIONS api/<controller:[\w-]+>/<id:\d+>/<action:[\w-]+>' => '<controller>/<action>',
            ],
        ],

        'cache' => [
            'class' => \yii\caching\FileCache::class,
        ],

        'user' => [
            'identityClass' => \app\models\User::class,
            'enableAutoLogin' => false,
        ],

        'errorHandler' => [
            'errorAction' => 'site/error',
        ],

        'mailer' => \yii\mail\MailerInterface::class,

        'log' => [
            'traceLevel' => YII_DEBUG ? 3 : 0,
            'targets' => [
                [
                    'class' => \yii\log\FileTarget::class,
                    'levels' => ['error', 'warning'],
                ],
            ],
        ],

        'db' => $db,
    ],

    'params' => $params,
];

if (YII_ENV_DEV) {

    $config['bootstrap'][] = 'debug';

    $config['modules']['debug'] = [
        'class' => \yii\debug\Module::class,
        //'allowedIPs' => ['127.0.0.1', '::1'],
    ];

    $config['bootstrap'][] = 'gii';

    $config['modules']['gii'] = [
        'class' => \yii\gii\Module::class,
        //'allowedIPs' => ['127.0.0.1', '::1'],
    ];
}

return $config;