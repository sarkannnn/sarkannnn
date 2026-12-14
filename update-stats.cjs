const fs = require('fs');

async function main() {
    const now = new Date();
    const year = now.getUTCFullYear();
    const today = now.toISOString().slice(0, 10);

    const query = `
      query($login: String!, $from: DateTime!, $to: DateTime!) {
        user(login: $login) {
          contributionsCollection(from: $from, to: $to) {
            contributionCalendar {
              totalContributions
              weeks {
                contributionDays {
                  date
                  contributionCount
                }
              }
            }
          }
        }
      }`;

    const response = await fetch('https://api.github.com/graphql', {
        method: 'POST',
        headers: {
            Authorization: `Bearer ${process.env.GH_TOKEN}`,
            'Content-Type': 'application/json'
        },
        body: JSON.stringify({
            query,
            variables: {
                login: 'sarkannnn',
                from: `${year}-01-01T00:00:00Z`,
                to: now.toISOString()
            }
        })
    });

    const result = await response.json();

    if (!response.ok || result.errors) {
        throw new Error(JSON.stringify(result.errors || response.status));
    }

    const calendar =
        result.data.user.contributionsCollection.contributionCalendar;

    const days = calendar.weeks
        .flatMap(w => w.contributionDays)
        .filter(d => d.date.startsWith(String(year)) && d.date <= today)
        .sort((a, b) => a.date.localeCompare(b.date));

    if (!days.length) throw new Error('No calendar data');

    const total = days.reduce((s, d) => s + d.contributionCount, 0);
    const active = days.filter(d => d.contributionCount > 0).length;

    let longest = 0;
    let streak = 0;

    for (const day of days) {
        streak = day.contributionCount > 0 ? streak + 1 : 0;
        longest = Math.max(longest, streak);
    }

    let current = 0;
    let i = days.length - 1;

    if (days[i].date === today && days[i].contributionCount === 0) i--;

    while (i >= 0 && days[i].contributionCount > 0) {
        current++;
        i--;
    }

    let svg = fs.readFileSync('stats.svg', 'utf8');

    const updates = [
        ['total', '2,500', total.toLocaleString('en-US')],
        ['active', '222', String(active)],
        ['longest', '53 days', `${longest} days`],
        ['current', '9 days', `${current} days`]
    ];

    for (const [key, oldValue, newValue] of updates) {
        const nodes = [...svg.matchAll(/<text\b[^>]*>[^<]*<\/text>/g)];

        const matches = nodes.filter(m =>
            m[0].includes(`data-stat="${key}"`)
        );

        const candidates = matches.length ? matches :
            nodes.filter(m =>
                m[0].replace(/<[^>]+>/g, '').trim() === oldValue
            );

        if (candidates.length !== 1) {
            throw new Error(`Cannot identify SVG field: ${key}`);
        }

        const original = candidates[0][0];

        let replacement = original.replace(
            />([^<]*)<\/text>/,
            `>${newValue}</text>`
        );

        if (!matches.length) {
            replacement = replacement.replace(
                '<text',
                `<text data-stat="${key}"`
            );
        }

        svg = svg.replace(original, replacement);
    }

    fs.writeFileSync('stats.svg', svg);
    console.log({ total, active, longest, current });
}

main().catch(err => {
    console.error(err.message);
    process.exit(1);
});
