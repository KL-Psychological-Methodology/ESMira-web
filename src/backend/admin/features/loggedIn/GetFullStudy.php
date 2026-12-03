<?php

namespace backend\admin\features\loggedIn;

use backend\admin\IsLoggedIn;
use backend\Configs;
use backend\exceptions\CriticalException;
use backend\exceptions\PageFlowException;
use backend\JsonOutput;
use backend\Permission;

class GetFullStudy extends IsLoggedIn {
    public function execAndOutput() {
        if ($this->studyId == 0)
            throw new PageFlowException('Missing study id');
        if (!($this->isAdmin || Permission::hasPermission($this->studyId, 'read') || Permission::hasPermission($this->studyId, 'write') || Permission::hasPermission($this->studyId, 'reward')))
            throw new PageFlowException('No permission');

        $studyStore = Configs::getDataStore()->getStudyStore();
        echo JsonOutput::successString('{"config": ' .$studyStore->getStudyConfigAsJson($this->studyId) .', "languages": ' .$studyStore->getAllLangConfigsAsJson($this->studyId) .'}');
    }
    
    public function exec(): array {
        throw new CriticalException('Internal error. GetFullStudy can only be used with execAndOutput()');
    }
}
