<?php

namespace backend;

use backend\exceptions\CriticalException;

class FileUploader {
	/**
	 * @var array
	 */
	private $fileData;
	public function __construct(array $fileData) {
		$this->fileData = $fileData;
	}
	public function upload(string $targetPath): bool {
		return move_uploaded_file($this->fileData['tmp_name'], $targetPath);
	}

	public function getContent():string {
		$contentAsString = file_get_contents($this->fileData['tmp_name']);
		if($contentAsString === false) {
			throw new CriticalException('Internal Server Error');
		}
		return $contentAsString;
	}
}