<?php

namespace backend;

use backend\exceptions\CriticalException;
use Throwable;

const IS_TEST_INSTANCE = PHP_SAPI == 'cli';

class Main {
    const SERVER_VERSION = 11,
        ACCEPTED_SERVER_VERSION = 7;
    public static $defaultPostInput = ''; //only used for testing

    /**
     * @throws CriticalException
     */
    static function sessionStart(): void {
        switch (session_status()) {
            case PHP_SESSION_ACTIVE:
                break;
            case PHP_SESSION_NONE:
                if (!IS_TEST_INSTANCE)
                    session_start();
                break;
            case PHP_SESSION_DISABLED:
            default:
                throw new CriticalException('This server does not support sessions!');
        }
    }

    static function setHeader($header): void {
        if (IS_TEST_INSTANCE)
            return;
        header($header);
    }

    static function getMilliseconds(): int {
        return function_exists('microtime') ? ((int)round(microtime(true) * 1000)) : time() * 1000;
    }

    static function reportError(Throwable $e, string $msg = 'Server had an error:') {
        self::report("$msg\n" . $e->getFile() . '(' . $e->getLine() . '): ' . $e->getMessage() . "\n" . $e->getTraceAsString());
    }
    static function report(string $msg): bool {
        return Configs::getDataStore()->getErrorReportStore()->saveErrorReport($msg);
    }
    static function getLang(bool $limitLang = true): string {
        if (isset($_GET['lang'])) {
            $lang = $_GET['lang'];
            $expires = 32532447600;
            if (gettype($expires) == "double") // check in case of 32 bit OS
                $expires = -1;
            self::setCookie('lang', $_GET['lang'], $expires);
        } elseif (isset($_COOKIE['lang']))
            $lang = $_COOKIE['lang'];
        elseif (isset($_SERVER['HTTP_ACCEPT_LANGUAGE'])) {
            $lang = substr($_SERVER['HTTP_ACCEPT_LANGUAGE'], 0, 2);
        } else $lang = Configs::get('defaultLang') ?: 'en';

        if ($limitLang) {
            switch ($lang) {
                case 'cs':
                case 'da':
                case 'de':
                case 'el':
                case 'en':
                case 'es':
                case 'fi':
                case 'fr':
                case 'he':
                case 'hi':
                case 'it':
                case 'ja':
                case 'ko':
                case 'nb_NO':
                case 'nl':
                case 'pl':
                case 'pt':
                case 'sv':
                case 'tl':
                case 'tr':
                case 'uk':
                case 'zk':
                    return $lang;
                default:
                    return 'en';
            }
        }
        return $lang;
    }

    static function getRawPostInput(): string {
        return IS_TEST_INSTANCE ? self::$defaultPostInput : file_get_contents('php://input');
    }

    static function getAccessKey(): string {
        if (isset($_GET['key']) && self::strictCheckInput($_GET['key'])) {
            $key = strtolower(trim($_GET['key']));
            self::setCookie('accessKey', $key);
            if (strlen($key))
                return $key;
        } elseif (isset($_COOKIE['accessKey']) && self::strictCheckInput($_COOKIE['accessKey'])) {
            $key = strtolower($_COOKIE['accessKey']);
            if (strlen($key))
                return $key;
        }

        return '';
    }

    static function setCookie(string $key, string $value, int $expires = -1) {
        if ($expires == -1)
            $expires = time() + 15552000;
        $_COOKIE[$key] = $value;
        if (IS_TEST_INSTANCE)
            return;
        if (version_compare(phpversion(), '7.3', '<'))
            setcookie($key, $value, $expires);
        else setcookie($key, $value, ['expires' => $expires, 'samesite' => 'Strict']);
    }
    static function deleteCookie($name) {
        self::setCookie($name, '', 1);
        unset($_COOKIE[$name]);
    }

    public static function strictCheckInput($s): bool {
        //Thanks to: https://dev.to/tillsanders/let-s-stop-using-a-za-z-4a0m
        return empty($s) || (strlen($s) < Configs::get('user_input_max_length') && preg_match('/^[\p{L}\p{M}\p{N}_\'\-().\s]+$/ui', $s));
    }

    static function arrayToCSV(array $data, string $csvDelimiter): string {
        return '"' . implode('"' . $csvDelimiter . '"', $data) . '"';
    }

	public static function escapeCsvValue(string $value): string {
		if($value === '') {
			return '""';
		}

		$newValue = $value;
		$isNumber = false;
		if(preg_match('/^-?\d+(\.\d+)?([eE][-+]?\d+)?$/', $value) === 1) {
			$isNumber = true;
		}
		$startsWithDangerousCharacter = in_array(mb_substr($value, 0,1), ["=", "+", "-", "@", "\t", "\r","\n", "＝", "＋", "－", "＠"]);

		 if(!$isNumber && $startsWithDangerousCharacter) {
                    $newValue = "'" . $value;
         }

	 	$newValue = str_replace('"', '""', $newValue);
	 	$safeValue = '"' . $newValue . '"';

	 	return $safeValue;
	}
}