<?php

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
            'cookieValidationKey' => 'dXTSVwbFq2Wm6SAhyUIqqB-nCW677OhO',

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