// Auto-seeds the 2 demo businesses (Swaa Holidays + Invincible Surveyors) if missing.
// Safe to run on every startup; skips businesses whose slug already exists.
const db = require('./db');
const { hash } = require('./auth');
const vault = require('./vault');

const DEMO_BUSINESSES = [
  {
    slug: 'swaa-holidays',
    name: 'Swaa Holidays',
    username: 'swaa_owner',
    info: [
      'Swaa Holidays Pvt. Ltd. — Travel & Tour Company based in Kathmandu, Nepal.',
      'Website: https://swaaholidays.com/',
      'Inbound Tours (Nepal): Trekking, wildlife & jungle safaris, cultural sightseeing, adventure sports (paragliding, bungee jumping).',
      'Outbound International Holidays: Japan, Thailand, Singapore, Vietnam, Malaysia, Bali, Bhutan, USA.',
      'Core Services: Domestic & international air ticketing, hotel & accommodation bookings, customized holiday packages.',
    ].join('\n'),
    vaultTopic: 'Tours & Packages',
    vaultTitle: 'Swaa Holidays Website & Packages',
    vaultUrl: 'https://swaaholidays.com/',
    crawl: true,
    fallbackText:
      'Swaa Holidays Pvt. Ltd. is a full-service travel and tour agency in Kathmandu, Nepal (https://swaaholidays.com/). ' +
      'We offer Inbound Nepal tours including trekking, jungle safaris, cultural sightseeing, paragliding, and bungee jumping. ' +
      'We also organize Outbound international holiday packages to Japan, Thailand, Singapore, Vietnam, Malaysia, Bali, Bhutan, and the USA, ' +
      'plus air ticketing, hotel reservations, and custom holiday itineraries. For exact package pricing and custom quotes, share your travel dates, group size, name, and phone/WhatsApp number.',
  },
  {
    slug: 'invincible-surveyors',
    name: 'Invincible Surveyors and Engineering Consultant',
    username: 'invincible_owner',
    info: [
      'Invincible Surveyors and Engineering Consultant Pvt. Ltd.',
      'Location: Lalitpur District (Godawari / Taukhel area), Bagmati Province, Nepal.',
      'Google Maps: https://maps.app.goo.gl/x3DujqtWudbgHmts8?g_st=aw',
      'Services: Land surveying, topographic & boundary surveys, engineering consultancy, site layout, mapping, and construction survey support.',
    ].join('\n'),
    vaultTopic: 'Surveying & Engineering',
    vaultTitle: 'Invincible Surveyors Services',
    vaultUrl: null,
    crawl: false,
    fallbackText:
      'Invincible Surveyors and Engineering Consultant Pvt. Ltd. is located in Lalitpur District (Godawari / Taukhel area), Bagmati Province, Nepal. ' +
      'We provide professional land surveying, topographic and boundary surveys, site layout and mapping, and engineering consultancy services. ' +
      'For site visit scheduling, project quotes, or consultation, please share your site location, project type, name, and phone number so our engineering team can follow up.',
  },
];

function seedDemo() {
  if (process.env.SEED_DEMO === 'false') return;
  const now = Date.now();
  const passHash = hash(process.env.OWNER_PASS || 'demo1234');

  for (const b of DEMO_BUSINESSES) {
    let org = db.prepare('select * from orgs where slug=?').get(b.slug);
    if (!org) {
      const info = db
        .prepare('insert into orgs(name,slug,plan,trial_ends,created_at) values(?,?,?,?,?)')
        .run(b.name, b.slug, 'business', now + 365 * 864e5, now);
      org = db.prepare('select * from orgs where id=?').get(info.lastInsertRowid);

      db.prepare('insert or ignore into users(username,hash,role,name,org_id) values(?,?,?,?,?)').run(
        b.username,
        passHash,
        'owner',
        b.name + ' Owner',
        org.id
      );

      db.prepare('insert into settings(key,value) values(?,?) on conflict(key) do update set value=excluded.value').run(
        'info:' + org.id,
        b.info
      );

      const baseSrcRes = db
        .prepare('insert into sources(topic,title,url,status,crawl,org_id,public,updated_at) values(?,?,?,?,0,?,0,?)')
        .run(b.vaultTopic, b.vaultTitle + ' (Overview)', null, 'ok', org.id, now);
      const baseSrc = db.prepare('select * from sources where id=?').get(baseSrcRes.lastInsertRowid);
      vault.addText(baseSrc, b.fallbackText);

      if (b.crawl && b.vaultUrl) {
        const crawlSrcRes = db
          .prepare('insert into sources(topic,title,url,status,crawl,org_id,public,updated_at) values(?,?,?,?,1,?,0,?)')
          .run(b.vaultTopic, b.vaultTitle, b.vaultUrl, 'crawling', org.id, now);
        const crawlSrc = db.prepare('select * from sources where id=?').get(crawlSrcRes.lastInsertRowid);
        vault.ingest(crawlSrc, { crawl: true, maxPages: 12 }).catch((e) => {
          console.error('Demo crawl error for', b.slug, e.message);
        });
      }
      console.log(`Seeded demo business: ${b.name} (/b/${b.slug})`);
    }
  }
}

module.exports = { seedDemo };
