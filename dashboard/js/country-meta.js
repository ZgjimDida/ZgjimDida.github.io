/*
 * Country metadata for the origin-country names used in the data (Albanian, upper case).
 * Exposes window.CountryMeta.
 *
 *   CountryMeta.get('GJERMANIA') -> { name, en, num, group, wb, special }
 *     en      English name
 *     num     ISO 3166-1 numeric code as a 3-digit string (used to match the world map); '' if none
 *     group   one of the partition groups below (every country is in exactly one)
 *     wb      true for the Western Balkans (a subset of CEFTA, used as an extra filter)
 *     special true for entries that are not a real origin country (domestic goods etc.)
 *
 * Groups (a partition, so shares add up to 100%):
 *   eu    EU-27
 *   cefta CEFTA: Albania, Bosnia and Herzegovina, Moldova, Montenegro, North Macedonia, Serbia
 *         (Kosovo is itself a CEFTA party, so it is not an origin)
 *   tr    Turkey
 *   cn    China (Hong Kong, Macao and Taiwan are reported separately and count as rest of world)
 *   row   Rest of the world
 * Filter-only (not part of the partition):
 *   wb    Western Balkans = CEFTA minus Moldova
 */
(function () {
  'use strict';

  var GROUPS = [
    { id: 'eu', label: 'EU-27' },
    { id: 'cefta', label: 'CEFTA' },
    { id: 'tr', label: 'Turkey' },
    { id: 'cn', label: 'China' },
    { id: 'row', label: 'Rest of world' }
  ];
  var FILTERS = [
    { id: 'all', label: 'All' },
    { id: 'eu', label: 'EU-27' },
    { id: 'cefta', label: 'CEFTA' },
    { id: 'wb', label: 'Western Balkans' },
    { id: 'tr', label: 'Turkey' },
    { id: 'cn', label: 'China' },
    { id: 'row', label: 'Rest of world' }
  ];

  // name in data : [English name, ISO numeric, group, flags]
  // flags: 'wb' = Western Balkans, 'special' = not a real country
  var RAW = {
    'GJERMANIA': ['Germany', '276', 'eu'],
    'TURQIA': ['Turkey', '792', 'tr'],
    'KINA': ['China', '156', 'cn'],
    'ITALIA': ['Italy', '380', 'eu'],
    'MAQEDONIA E VERIUT': ['North Macedonia', '807', 'cefta', 'wb'],
    'SHQIPËRI': ['Albania', '008', 'cefta', 'wb'],
    'GREQIA': ['Greece', '300', 'eu'],
    'POLONIA': ['Poland', '616', 'eu'],
    'SËRBIA': ['Serbia', '688', 'cefta', 'wb'],
    'INDIA': ['India', '356', 'row'],
    'ARABIA SAUDITE': ['Saudi Arabia', '682', 'row'],
    'SLLOVENIA': ['Slovenia', '705', 'eu'],
    'KROACIA': ['Croatia', '191', 'eu'],
    'BULLGARIA': ['Bulgaria', '100', 'eu'],
    'BRAZILI': ['Brazil', '076', 'row'],
    'AUSTRIA': ['Austria', '040', 'eu'],
    'FRANCA': ['France', '250', 'eu'],
    'SHTETET E BASHKUARA': ['United States', '840', 'row'],
    'RUMANIA': ['Romania', '642', 'eu'],
    'SPANJA': ['Spain', '724', 'eu'],
    'EGJIPTI': ['Egypt', '818', 'row'],
    'HUNGARIA': ['Hungary', '348', 'eu'],
    'REPUBLIKA QEKE': ['Czechia', '203', 'eu'],
    'MBRETËRIA E BASHKUAR': ['United Kingdom', '826', 'row'],
    'HOLANDA': ['Netherlands', '528', 'eu'],
    'BOSNIA DHE HERCEGOVINA': ['Bosnia and Herzegovina', '070', 'cefta', 'wb'],
    'ZVICRRA': ['Switzerland', '756', 'row'],
    'MALI I ZI': ['Montenegro', '499', 'cefta', 'wb'],
    'VIETNAMI': ['Vietnam', '704', 'row'],
    'BANGLADESHI': ['Bangladesh', '050', 'row'],
    'JAPANI': ['Japan', '392', 'row'],
    'BELGJIKA': ['Belgium', '056', 'eu'],
    'SLLOVAKIA': ['Slovakia', '703', 'eu'],
    'SUEDIA': ['Sweden', '752', 'eu'],
    'KUVAJTI': ['Kuwait', '414', 'row'],
    'ALGJERI': ['Algeria', '012', 'row'],
    'UKRAINA': ['Ukraine', '804', 'row'],
    'DANIMARKA': ['Denmark', '208', 'eu'],
    'TAJLANDA': ['Thailand', '764', 'row'],
    'KOREA': ['South Korea', '410', 'row'],
    'INDONESIA': ['Indonesia', '360', 'row'],
    'IRANI': ['Iran', '364', 'row'],
    'ARGJENTINA': ['Argentina', '032', 'row'],
    'MOROKO': ['Morocco', '504', 'row'],
    'KAMBOXHA': ['Cambodia', '116', 'row'],
    'IRLANDA': ['Ireland', '372', 'eu'],
    'EKUADORI': ['Ecuador', '218', 'row'],
    'PORTUGALIA': ['Portugal', '620', 'eu'],
    'PAKISTANI': ['Pakistan', '586', 'row'],
    'TAJVANI': ['Taiwan', '158', 'row'],
    'LITUANIA': ['Lithuania', '440', 'eu'],
    'MIANMARI': ['Myanmar', '104', 'row'],
    'SHRI LANKA': ['Sri Lanka', '144', 'row'],
    'KOLUMBIA': ['Colombia', '170', 'row'],
    'MEKSIKO': ['Mexico', '484', 'row'],
    'MALEJZIA': ['Malaysia', '458', 'row'],
    'EM.E BASHKUARA ARABE': ['United Arab Emirates', '784', 'row'],
    'NORVEGJIA': ['Norway', '578', 'row'],
    'QIPRO': ['Cyprus', '196', 'eu'],
    'PARAGVAJI': ['Paraguay', '600', 'row'],
    'KUATARI': ['Qatar', '634', 'row'],
    'SINGAPURI': ['Singapore', '702', 'row'],
    'LIBIA': ['Libya', '434', 'row'],
    'AFRICA JUGORE': ['South Africa', '710', 'row'],
    'FINLANDA': ['Finland', '246', 'eu'],
    'UGANDA': ['Uganda', '800', 'row'],
    'LUKSEMBURGU': ['Luxembourg', '442', 'eu'],
    'KOSTA RIKA': ['Costa Rica', '188', 'row'],
    'IZAELI': ['Israel', '376', 'row'],
    'HONG KONGU': ['Hong Kong', '344', 'row'],
    'KANADA': ['Canada', '124', 'row'],
    'FILIPINET': ['Philippines', '608', 'row'],
    'KIRGIS': ['Kyrgyzstan', '417', 'row'],
    'LATVIA': ['Latvia', '428', 'eu'],
    'TUNIZIA': ['Tunisia', '788', 'row'],
    'IRAKU': ['Iraq', '368', 'row'],
    'TURKMENISTANI': ['Turkmenistan', '795', 'row'],
    'PERUJA': ['Peru', '604', 'row'],
    'MOLDAVIA': ['Moldova', '498', 'cefta'],
    'AZERBEIXHANI': ['Azerbaijan', '031', 'row'],
    'ESTONIA': ['Estonia', '233', 'eu'],
    'SAN MARINO': ['San Marino', '674', 'row'],
    'MALTA': ['Malta', '470', 'eu'],
    'KILI': ['Chile', '152', 'row'],
    'AUSTRALIA': ['Australia', '036', 'row'],
    'OMANI': ['Oman', '512', 'row'],
    'ARMENIA': ['Armenia', '051', 'row'],
    'UZBEKISTANI': ['Uzbekistan', '860', 'row'],
    'LAOS': ['Laos', '418', 'row'],
    'LIHTENSHTAJNI': ['Liechtenstein', '438', 'row'],
    'JORDANI': ['Jordan', '400', 'row'],
    'KENIA': ['Kenya', '404', 'row'],
    'Prodhime Vendore': ['Domestic products', '', 'row', 'special'],
    'KAMERUNI': ['Cameroon', '120', 'row'],
    'TRINIDADI- TOBAGO': ['Trinidad and Tobago', '780', 'row'],
    'REPUBLIKA DOMINIKANE': ['Dominican Republic', '214', 'row'],
    'ANTARKTIKA': ['Antarctica', '010', 'row'],
    'ISLANDA': ['Iceland', '352', 'row'],
    'ZELANDA E RE': ['New Zealand', '554', 'row'],
    'KÔTE D-IVOIRE': ["Côte d'Ivoire", '384', 'row'],
    'TANZANIA': ['Tanzania', '834', 'row'],
    'HONDURASI': ['Honduras', '340', 'row'],
    'KAZAKISTANI': ['Kazakhstan', '398', 'row'],
    'ETIOPIA': ['Ethiopia', '231', 'row'],
    'SIRIA, REPUBLIKA ARABE': ['Syria', '760', 'row'],
    'MAURITUSI': ['Mauritius', '480', 'row'],
    'URUGVAJI': ['Uruguay', '858', 'row'],
    'BELARUS': ['Belarus', '112', 'row'],
    'KUBA': ['Cuba', '192', 'row'],
    'NIGERIA': ['Nigeria', '566', 'row'],
    'SIERRA-LEONE': ['Sierra Leone', '694', 'row'],
    'BOLIVIA': ['Bolivia', '068', 'row'],
    'NIKARAGUA': ['Nicaragua', '558', 'row'],
    'RUANDA': ['Rwanda', '646', 'row'],
    'GJEORGJIA': ['Georgia', '268', 'row'],
    'LIBANI': ['Lebanon', '422', 'row'],
    'TAGJIKISTANI': ['Tajikistan', '762', 'row'],
    'REP.QËND. AFRIKËS': ['Central African Republic', '140', 'row'],
    'FIXHI': ['Fiji', '242', 'row'],
    'ZAMBIA': ['Zambia', '894', 'row'],
    'MADAGASKARI': ['Madagascar', '450', 'row'],
    'Mallra të Denacionalizuara': ['Denationalised goods', '', 'row', 'special'],
    'TER.OKUP. PALESTINËS': ['Palestinian territories', '275', 'row'],
    'AFGANISTANI': ['Afghanistan', '004', 'row'],
    'FEDERATA RUSE': ['Russia', '643', 'row'],
    'KEPI I GJELBERT': ['Cape Verde', '132', 'row'],
    'GANA': ['Ghana', '288', 'row'],
    'VENECUELA': ['Venezuela', '862', 'row'],
    'ZIMBABVEJA': ['Zimbabwe', '716', 'row'],
    'GU.E RE PAPUA': ['Papua New Guinea', '598', 'row'],
    'GUATEMALA': ['Guatemala', '320', 'row'],
    'ISH.VIRGJINE, SH.B.A.': ['US Virgin Islands', '850', 'row'],
    'ANDORA': ['Andorra', '020', 'row'],
    'BAHREIN': ['Bahrain', '048', 'row'],
    'NIGERI': ['Niger', '562', 'row'],
    'MAURITANIA': ['Mauritania', '478', 'row'],
    'NAMIBIA': ['Namibia', '516', 'row'],
    'TER.BRIT.OQEANIT IND.': ['British Indian Ocean Territory', '086', 'row'],
    'GABONI': ['Gabon', '266', 'row'],
    'SENEGALI': ['Senegal', '686', 'row'],
    'MAKAO': ['Macao', '446', 'row'],
    'ANTIGA-BARBUDA': ['Antigua and Barbuda', '028', 'row'],
    'MONAKO': ['Monaco', '492', 'row'],
    'BAHAMAT': ['Bahamas', '044', 'row'],
    'KOMOROSI': ['Comoros', '174', 'row'],
    'MALAUI': ['Malawi', '454', 'row'],
    'SUDANI': ['Sudan', '729', 'row'],
    'ISHUJT E KRISHTLINDJEVE': ['Christmas Island', '162', 'row'],
    'GUINE': ['Guinea', '324', 'row'],
    'GAMBIA': ['Gambia', '270', 'row'],
    'NJUE': ['Niue', '570', 'row'],
    'TUVALU': ['Tuvalu', '798', 'row'],
    'ERITREA': ['Eritrea', '232', 'row'],
    'ISHUJT KAJMAN': ['Cayman Islands', '136', 'row'],
    'KONGO': ['Congo', '178', 'row'],
    'EL SALVADORI': ['El Salvador', '222', 'row'],
    'GUERNSI': ['Guernsey', '831', 'row'],
    'BURKINA FASO': ['Burkina Faso', '854', 'row'],
    'SAHARAJA PERENDIMORE': ['Western Sahara', '732', 'row'],
    'MALDIVET': ['Maldives', '462', 'row'],
    'PANAMAJA': ['Panama', '591', 'row'],
    'MALI': ['Mali', '466', 'row'],
    'ISHULLI I BURRIT': ['Isle of Man', '833', 'row'],
    'MOZAMBIKU': ['Mozambique', '508', 'row'],
    'DOMINIKA': ['Dominica', '212', 'row'],
    'GUAJANA': ['Guyana', '328', 'row'],
    'KOREA DP': ['North Korea', '408', 'row'],
    'SHËN KITS-NEVIS': ['Saint Kitts and Nevis', '659', 'row'],
    'BOTSVANA': ['Botswana', '072', 'row'],
    'BARBADOSI': ['Barbados', '052', 'row'],
    'BELIZA': ['Belize', '084', 'row'],
    'NAURU': ['Nauru', '520', 'row'],
    'SHTET I VATIKANIT': ['Vatican City', '336', 'row'],
    'XHAMAJKA': ['Jamaica', '388', 'row'],
    'SHEN BARTELEMI': ['Saint Barthélemy', '652', 'row'],
    'MAJOTE': ['Mayotte', '175', 'row'],
    'ISH.SHTET.BASHK.': ['US Minor Outlying Islands', '581', 'row'],
    'GRENADA': ['Grenada', '308', 'row'],
    'GRENLANDA': ['Greenland', '304', 'row'],
    'ISHUJT KUK': ['Cook Islands', '184', 'row'],
    'ISHUJT E KOKOSIT': ['Cocos (Keeling) Islands', '166', 'row'],
    'ISHUJT FARO': ['Faroe Islands', '234', 'row'],
    'NEPALI': ['Nepal', '524', 'row'],
    'GJIBUTI': ['Djibouti', '262', 'row'],
    'MONTSERATI': ['Montserrat', '500', 'row'],
    'CEUTA': ['Ceuta', '', 'row'],
    'HAITI': ['Haiti', '332', 'row'],
    'XHERSI': ['Jersey', '832', 'row'],
    'ISH.ANT.HOLANDES': ['Netherlands Antilles (former)', '', 'row'],
    'MONGOLIA': ['Mongolia', '496', 'row'],
    'ISH.TURKE-KAIKO': ['Turks and Caicos Islands', '796', 'row'],
    'SVAZILANDA': ['Eswatini', '748', 'row'],
    'ISHUJT SEISHEL': ['Seychelles', '690', 'row'],
    'GUADALUP': ['Guadeloupe', '312', 'row'],
    'SHËN HELENA': ['Saint Helena', '654', 'row'],
    'BERMUDAT': ['Bermuda', '060', 'row'],
    'BONER (SHEN EUSTATIUS DHE SABA)': ['Bonaire, Sint Eustatius and Saba', '535', 'row'],
    'PITKAIRNI': ['Pitcairn Islands', '612', 'row'],
    'TOKELAU': ['Tokelau', '772', 'row'],
    'POLINEZIA FRANCEZE': ['French Polynesia', '258', 'row'],
    'UALISI DHE FTUNA': ['Wallis and Futuna', '876', 'row'],
    'SAMOA AMERIKANE': ['American Samoa', '016', 'row'],
    'KALEDONIA E RE': ['New Caledonia', '540', 'row']
  };

  var byName = {}, byNum = {};
  Object.keys(RAW).forEach(function (name) {
    var r = RAW[name];
    var m = { name: name, en: r[0], num: r[1], group: r[2], wb: r[3] === 'wb', special: r[3] === 'special' };
    byName[name] = m;
    if (m.num) byNum[m.num] = m;
  });

  var groupLabel = {};
  GROUPS.forEach(function (g) { groupLabel[g.id] = g.label; });
  groupLabel.wb = 'Western Balkans';
  groupLabel.all = 'All';

  // Unknown names fall back to "rest of world" with no map code.
  function get(name) {
    return byName[name] || { name: name, en: '', num: '', group: 'row', wb: false, special: false, unknown: true };
  }

  function inFilter(name, filter) {
    if (!filter || filter === 'all') return true;
    var m = get(name);
    return filter === 'wb' ? m.wb : m.group === filter;
  }

  window.CountryMeta = {
    GROUPS: GROUPS,
    FILTERS: FILTERS,
    get: get,
    byNum: function (num) { return byNum[num] || null; },
    groupLabel: function (id) { return groupLabel[id] || id; },
    inFilter: inFilter,
    // "Germany" style label for display next to the Albanian name
    english: function (name) { return get(name).en; }
  };
})();
