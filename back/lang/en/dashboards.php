<?php

return [
    'indicator_disabled' => 'The deferred calculation of indicators is currently unavailable.',
    'indicator_stale' => 'This indicator has changed. Refresh it before asking for recalculation.',
    'indicator_limit' => 'The limit of the indicators or their versions is reached.',
    'indicator_input' => 'The parameters of this indicator are invalid.',
    'indicator_dispatch_failed' => 'The calculation cannot be put into line at present. Try again.',
    'indicator_queued' => 'The request for the calculation of this indicator has been taken into account.',
    'closed' => 'Only the filters provided for this scoreboard are accepted.',
    'period' => 'Choose a maximum of 31 inclusive days window.',
    'source_unavailable' => 'This indicator is temporarily unavailable. Please refresh his card.',
    'import' => 'Import of persons',
    'unlinked' => 'File without a linked account',
    'availability' => 'Personal availability',
    'FINANCE_REQUIRED' => 'Monitoring of budgets does not yet have a business source. No amount is estimated.',
    'REP_002_REQUIRED' => 'The progress of the teams awaits a contextualized business definition and an adapted aggregated source. No results are estimated.',
    'views' => [
        'direction' => 'Directorate',
        'manager' => 'Manager',
        'coach' => 'Coach',
        'player' => 'Player',
        'administration' => 'Administration',
    ],
    'cards' => [
        'active_people' => [
            'label' => 'Active staff',
            'definition' => 'Current number of active status records in the organization. Does not represent a roster or sporting eligibility.',
        ],
        'expiring_contracts' => [
            'label' => 'Contracts expiring',
            'definition' => 'Signed or active contracts with an end date included in the chosen window. References and dates only, no financial term.',
        ],
        'overdue_deliverables' => [
            'label' => 'Deliveries late sponsors',
            'definition' => 'Proper deliverables whose deadline is exceeded at the time of consultation. All dates; a declared delivery is not a validation.',
        ],
        'activities' => [
            'label' => 'Accessible activities',
            'definition' => 'Unarchive activities straddling the chosen local window, depending on your current audience. Cancellations remain identified. No presence is inferred.',
        ],
        'matches' => [
            'label' => 'Accessible matches',
            'definition' => 'Dating overlapping the window chosen and visible with your current assignments. The status is not valid; no victory rate is calculated.',
        ],
        'registration_due' => [
            'label' => 'Premiums of registration',
            'definition' => 'Latest revisions of active cases with an outstanding future maturity in the chosen window. No payment, roster or detail of exhibit.',
        ],
        'invitations' => [
            'label' => 'My summons',
            'definition' => 'Convenations sent to your current account and form, still linked to the correct version of activity. All dates; response stated, no evidence of presence.',
        ],
        'availability' => [
            'label' => 'My availability',
            'definition' => 'Creerks of your record linked to the active account, overlapping the chosen window. No access to another player\'s availability or comments.',
        ],
        'calculations' => [
            'label' => 'My statistical calculations',
            'definition' => 'Private calculations requested by your account in this case, still allowed by the audience of matches. An obsolete or interrupted result remains masked. All periods specific to fixed samples.',
        ],
        'unlinked_people' => [
            'label' => 'Files without an account',
            'definition' => 'Current datasheets without a linked user account. This does not mean that an invitation should be sent. No civil name or contact posted.',
        ],
        'people_imports' => [
            'label' => 'Monitoring of imports of persons',
            'definition' => 'Imports of the holder and their current status, all dates. Neither file, cell, column correspondence, private error or automatic launch.',
        ],
        'budgets' => [
            'label' => 'Budgets',
            'definition' => 'Budget indicator for a financial source implemented and authorized.',
        ],
        'team_progress' => [
            'label' => 'Progress of the teams',
            'definition' => 'Sports aggregates versioned and calculated in the background, on coherent contexts. No heavy calculations triggered since this table.',
        ],
    ],
];
