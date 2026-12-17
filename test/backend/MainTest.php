<?php
declare(strict_types=1);

namespace backend;

use backend\Configs;
use backend\DataStoreInterface;
use backend\Main;
use backend\subStores\ErrorReportStore;
use testConfigs\BaseTestSetup;

require_once __DIR__ . '/../autoload.php';

class MainTest extends BaseTestSetup {
	function test_report() {
		$errorReportStoreObserver = $this->createMock(ErrorReportStore::class);
		$errorReportStoreObserver->expects($this->once())
			->method('saveErrorReport')
			->with($this->equalTo('UnitTest'));
		
		$dataStoreObserver = $this->createMock(DataStoreInterface::class);
		$dataStoreObserver->expects($this->once())
			->method('getErrorReportStore')
			->willReturnCallback(function() use($errorReportStoreObserver) {
				return $errorReportStoreObserver;
			});
		
		Configs::injectDataStore($dataStoreObserver);
		
		Main::report('UnitTest');
		Configs::resetAll();
	}
	
	function test_getLang() {
		$this->assertEquals('en', Main::getLang());
		
		$_SERVER['HTTP_ACCEPT_LANGUAGE'] = 'en';
		$this->assertEquals('en', Main::getLang(false));
		$_SERVER['HTTP_ACCEPT_LANGUAGE'] = null;
		
		$_COOKIE['lang'] = 'en';
		$this->assertEquals('en', Main::getLang(false));
		$_COOKIE['lang'] = null;
		
		$_GET['lang'] = 'en';
		$this->assertEquals('en', Main::getLang(false));
	}
	
	function test_getAccessKey() {
		$_GET['key'] = 'key1';
		$this->assertEquals('key1', Main::getAccessKey());
		$_GET['key'] = null;
		
		$_COOKIE['accessKey'] = 'key2';
		$this->assertEquals('key2', Main::getAccessKey());
		
		$_COOKIE['accessKey'] = 'illegal$%&';
		$this->assertEquals('', Main::getAccessKey());
		$_COOKIE['accessKey'] = null;
		
		$this->assertEquals('', Main::getAccessKey());
	}
	
	function test_strictCheckInput() {
		$this->assertTrue(Main::strictCheckInput(''));
		$this->assertTrue(Main::strictCheckInput('0123456789'));
		$this->assertTrue(Main::strictCheckInput('abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ'));
		$this->assertTrue(Main::strictCheckInput('äöüÄÖÜß'));
		$this->assertTrue(Main::strictCheckInput('Психічне здоров\'я у повсякденному житті'));
		$this->assertFalse(Main::strictCheckInput('!'));
		$this->assertFalse(Main::strictCheckInput(':'));
		$this->assertFalse(Main::strictCheckInput(':'));
	}
	
	function test_arrayToCSV() {
		$this->assertEquals('"key1","key2","key3"', Main::arrayToCSV(['key1', 'key2', 'key3'], ','));
	}

	function test_escapeCsvValue() {
		$this->assertEquals('""', Main::escapeCsvValue(''));
		$this->assertEquals('"I am innocent."', Main::escapeCsvValue('I am innocent.'));
		$this->assertEquals('"-273.15"', Main::escapeCsvValue('-273.15'));
		$this->assertEquals('"9.75"', Main::escapeCsvValue('9.75'));
		$this->assertEquals('"\'=SUM(21+21)"', Main::escapeCsvValue('=SUM(21+21)'));
		$this->assertEquals('"\'-one"', Main::escapeCsvValue('-one'));
		$this->assertEquals("\"'\tStandMyGround\"", Main::escapeCsvValue("\tStandMyGround"));
		$this->assertEquals('"\'＝SUM(21+21)"', Main::escapeCsvValue('＝SUM(21+21)'));
		$this->assertEquals('"Stand""by""me"', Main::escapeCsvValue('Stand"by"me'));
		$this->assertEquals('"0"', Main::escapeCsvValue('0'));
	}

}