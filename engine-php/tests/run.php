<?php

declare(strict_types=1);

// Dependency-free test runner: `php engine-php/tests/run.php`
// Runs the same fixtures as the TypeScript engine so both stay identical.

spl_autoload_register(function (string $class): void {
    $prefix = 'CleanBook\\Engine\\';
    if (str_starts_with($class, $prefix)) {
        require __DIR__ . '/../src/' . str_replace('\\', '/', substr($class, strlen($prefix))) . '.php';
    }
});

use CleanBook\Engine\Availability\SlotFinder;
use CleanBook\Engine\Pricing\PriceCalculator;
use CleanBook\Engine\Pricing\QuoteError;

$fx = fn (string $f) => json_decode((string) file_get_contents(__DIR__ . "/../../fixtures/{$f}"), true, 512, JSON_THROW_ON_ERROR);
$config = $fx('sample-company.json');
$pass = 0;
$fail = 0;
$check = function (string $name, bool $ok, string $detail = '') use (&$pass, &$fail): void {
    $ok ? $pass++ : $fail++;
    echo ($ok ? 'ok     ' : 'FAIL   ') . $name . ($ok || $detail === '' ? '' : "  -> {$detail}") . PHP_EOL;
};

$calc = new PriceCalculator($config);
foreach ($fx('pricing-cases.json') as $case) {
    $q = $calc->quote($case['input']);
    $exp = $case['expect'];
    $diffs = [];
    foreach ($exp as $k => $v) {
        if ($q[$k] !== $v) {
            $diffs[] = "{$k}: got " . json_encode($q[$k]) . ' want ' . json_encode($v);
        }
    }
    $lineSum = array_sum(array_column($q['lines'], 'cents'));
    if ($lineSum !== $q['totalCents']) {
        $diffs[] = "lines add to {$lineSum}, total {$q['totalCents']}";
    }
    $check("price: {$case['name']}", !$diffs, implode('; ', $diffs));
}

foreach ($fx('invalid-cases.json') as $case) {
    try {
        $calc->quote($case['input']);
        $check("reject: {$case['name']}", false, 'no error thrown');
    } catch (QuoteError $e) {
        $check("reject: {$case['name']}", $e->errorCode === $case['error'], "got {$e->errorCode}");
    }
}

$slots = new SlotFinder($config);
$now = ['date' => '2026-12-11', 'minutes' => 13 * 60 + 20];
$sat = $slots->daySlots('2026-12-12', $now);
$check('availability: lead time blocks tomorrow morning only', $sat['available'] && array_column($sat['windows'], 'available') === [false, false, false, true]);
$check('availability: Sunday closed', $slots->daySlots('2026-12-13', $now)['reason'] === 'closed');
$check('availability: Christmas blocked', $slots->daySlots('2026-12-25', $now)['reason'] === 'blocked');
$check('availability: past', $slots->daySlots('2026-12-10', $now)['reason'] === 'past');
$check('availability: too far', $slots->daySlots('2027-02-15', $now)['reason'] === 'too_far');
$booked = ['2026-12-14|w08' => 3, '2026-12-14|w10' => 1];
$mon = $slots->daySlots('2026-12-14', $now, $booked);
$check('availability: full window', $mon['windows'][0]['available'] === false && $mon['windows'][1]['spotsLeft'] === 2);
$full = [];
foreach ($config['schedule']['windows'] as $w) {
    $full["2026-12-15|{$w['id']}"] = 3;
}
$check('availability: full day', $slots->daySlots('2026-12-15', $now, $full)['reason'] === 'full');
$check('availability: bookable check', !$slots->isWindowBookable('2026-12-14', 'w08', $now, $booked) && $slots->isWindowBookable('2026-12-14', 'w10', $now, $booked));
$check('availability: month lengths', count($slots->monthSlots('2027-02', $now)) === 28 && count($slots->monthSlots('2026-12', $now)) === 31);
$check('availability: bad date rejected', $slots->daySlots('2026-02-30', $now)['reason'] === 'invalid');
// Asia/Kolkata has a fixed +05:30 offset, so this test can't be broken by daylight-saving or law changes.
$kolkata = $config;
$kolkata['company']['timezone'] = 'Asia/Kolkata';
$tzNow = (new SlotFinder($kolkata))->companyNow(new DateTimeImmutable('2026-12-11T20:00:00Z'));
$check('availability: company time zone (UTC 20:00 is 01:30 next day in Kolkata)', $tzNow === ['date' => '2026-12-12', 'minutes' => 90], json_encode($tzNow));

echo PHP_EOL . "{$pass} passed, {$fail} failed" . PHP_EOL;
exit($fail ? 1 : 0);
