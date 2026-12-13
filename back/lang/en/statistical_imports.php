<?php

return [
    'csv' => 'Use a UTF-8 CSV of up to 1 MiB and 100 data rows, separated by commas or semicolons.',
    'schema' => 'The headers should pick up the observations fields, with no column unknown. The identifiers and versions must be explicit.',
    'saved' => 'Private preview recorded. No comments created.',
    'reference' => 'Reference not found, inaccessible or incompatible in this organization.',
    'duplicate' => 'Identical line already present in this file.',
    'columns' => 'The number of cells does not correspond to the headers.',
    'stale' => 'The metric or a reference has changed: prepare a new file up to date.',
    'version' => 'This import has changed. Please update its follow-up before proceeding.',
    'empty' => 'No valid line to import. Prepare a corrected file.',
    'rejected' => 'Explicitly confirm that invalid lines will be ignored.',
    'disabled' => 'The processing of statistical CSV must be activated by an operator after a recipe.',
    'queued' => 'Import confirmed. See the follow-up for the comments actually created.',
    'dispatch_failed' => 'The queuing failed. Import is retained; use the resumption after re-use of service.',
];
