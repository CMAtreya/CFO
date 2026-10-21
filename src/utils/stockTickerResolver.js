// ═══════════════════════════════════════════════════════════════════════════════
// MyCFO — Stock Ticker & Broker Code Resolver
// Automatically maps ICICI Direct / broker codes, ISINs, and fuzzy company names
// to official NSE / BSE symbols so live price fetches never fail or return wrong data.
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * 1. ICICI DIRECT TO NSE SYMBOL MAPPING
 * ICICI Direct uses proprietary mnemonic codes (often 6 chars) instead of official NSE tickers.
 * This dictionary translates ICICI codes directly into standard NSE symbols.
 */
export const ICICI_TO_NSE_MAP = {
  // ─── Nifty 50 & Heavyweights ───────────────────────────────────────────────
  'INFTEC': 'INFY',          // Infosys
  'HDFBAN': 'HDFCBANK',      // HDFC Bank
  'RELIND': 'RELIANCE',      // Reliance Industries
  'STABAN': 'SBIN',          // State Bank of India
  'LARTOU': 'LT',            // Larsen & Toubro
  'ICIBAN': 'ICICIBANK',     // ICICI Bank
  'AXIBAN': 'AXISBANK',      // Axis Bank
  'KOTMAH': 'KOTAKBANK',     // Kotak Mahindra Bank
  'TATMOT': 'TATAMOTORS',    // Tata Motors
  'TATMTR': 'TATAMOTORS',    // Tata Motors
  'TATSTE': 'TATASTEEL',     // Tata Steel
  'TATCON': 'TCS',           // Tata Consultancy Services
  'TATCNS': 'TCS',           // TCS
  'BHAAIR': 'BHARTIARTL',    // Bharti Airtel
  'HINLEV': 'HINDUNILVR',    // Hindustan Unilever
  'ASIPAI': 'ASIANPAINT',    // Asian Paints
  'MARUTI': 'MARUTI',        // Maruti Suzuki
  'SUNPHA': 'SUNPHARMA',     // Sun Pharma
  'TITIND': 'TITAN',         // Titan Company
  'BAJFIN': 'BAJFINANCE',    // Bajaj Finance
  'BAFINS': 'BAJAJFINSV',    // Bajaj Finserv
  'MAHMAH': 'M&M',           // Mahindra & Mahindra
  'POWGRI': 'POWERGRID',     // Power Grid Corporation
  'NTPC':   'NTPC',          // NTPC
  'COALIN': 'COALINDIA',     // Coal India
  'ULTCEM': 'ULTRACEMCO',    // UltraTech Cement
  'NESIND': 'NESTLEIND',     // Nestle India
  'GRAIND': 'GRASIM',        // Grasim Industries
  'ADAPOR': 'ADANIPORTS',    // Adani Ports
  'ADAENT': 'ADANIENT',      // Adani Enterprises
  'TECHMA': 'TECHM',         // Tech Mahindra
  'HCLTEC': 'HCLTECH',       // HCL Technologies
  'DIVLAB': 'DIVISLAB',      // Divi's Laboratories
  'DRREDD': 'DRREDDY',       // Dr. Reddy's
  'APOHOS': 'APOLLOHOSP',    // Apollo Hospitals
  'BAAUTO': 'BAJAJ-AUTO',    // Bajaj Auto
  'EICMOT': 'EICHERMOT',     // Eicher Motors
  'HERHON': 'HEROMOTOCO',    // Hero MotoCorp
  'BHAPET': 'BPCL',          // Bharat Petroleum
  'INDOIL': 'IOC',           // Indian Oil Corporation
  'ONGC':   'ONGC',          // ONGC
  'HINDAL': 'HINDALCO',      // Hindalco Industries
  'JSWSTE': 'JSWSTEEL',      // JSW Steel
  'TATPOW': 'TATAPOWER',     // Tata Power
  'BHAHEA': 'BHEL',          // BHEL
  'WIPRO':  'WIPRO',         // Wipro
  'CIPLA':  'CIPLA',         // Cipla
  'ITC':    'ITC',           // ITC

  // ─── Banking & Financial Services ──────────────────────────────────────────
  'BANBAR': 'BANKBARODA',    // Bank of Baroda
  'PUNNAT': 'PNB',           // Punjab National Bank
  'CANBAN': 'CANBK',         // Canara Bank
  'FEDBAN': 'FEDERALBNK',    // Federal Bank
  'INDBA':  'INDUSINDBK',    // IndusInd Bank
  'IDFBAN': 'IDFCFIRSTB',    // IDFC First Bank
  'YESBAN': 'YESBANK',       // Yes Bank
  'CENTRA': 'CENTRALBK',     // Central Bank of India
  'MAHBAN': 'MAHABANK',      // Bank of Maharashtra
  'BANMAH': 'MAHABANK',      // Bank of Maharashtra
  'UCOBAN': 'UCOBANK',       // UCO Bank
  'INDOVE': 'IOB',           // Indian Overseas Bank
  'KARVYS': 'KARURVYSYA',    // Karur Vysya Bank
  'DCBBAN': 'DCBBANK',       // DCB Bank
  'RBLBAN': 'RBLBANK',       // RBL Bank
  'CSBBAN': 'CSBBANK',       // CSB Bank
  'SOUIND': 'SOUTHBANK',     // South Indian Bank
  'UTIBAN': 'AXISBANK',      // Axis Bank (former UTI Bank)
  'J&KBAN': 'J&KBANK',       // J&K Bank
  'LICHOU': 'LICHSGFIN',     // LIC Housing Finance
  'L&TFH':  'LTF',           // L&T Finance
  'LTF':    'LTF',           // L&T Finance
  'CHOMAN': 'CHOLAFIN',      // Cholamandalam Investment
  'MUTFIN': 'MUTHOOTFIN',    // Muthoot Finance
  'MANFIN': 'MANAPPURAM',    // Manappuram Finance
  'POWFIN': 'PFC',           // Power Finance Corporation
  'REC':    'RECLTD',        // REC Limited
  'RECLTD': 'RECLTD',        // REC Limited
  'IREDA':  'IREDA',         // IREDA
  'JIOFIN': 'JIOFIN',        // Jio Financial Services
  'MAXFIN': 'MFSL',          // Max Financial Services
  'SBILIF': 'SBILIFE',       // SBI Life Insurance
  'HDCLIF': 'HDFCLIFE',      // HDFC Life Insurance
  'ICIPRU': 'ICICIPRULI',    // ICICI Prudential Life
  'ICILOM': 'ICICIGI',       // ICICI Lombard
  'LICI':   'LICI',          // Life Insurance Corporation
  'GICRE':  'GICRE',         // General Insurance Corporation
  'NEWIND': 'NIACL',         // New India Assurance
  'STARHE': 'STARHEALTH',    // Star Health Insurance
  'CDSL':   'CDSL',          // CDSL
  'BSE':    'BSE',           // BSE Limited
  'MCX':    'MCX',           // MCX
  'CAMS':   'CAMS',          // CAMS
  'KFIN':   'KFINTECH',      // KFin Technologies
  'ANGONE': 'ANGELONE',      // Angel One
  'MOTWAL': 'MOTILALOFS',    // Motilal Oswal
  'EDELWE': 'EDELWEISS',     // Edelweiss
  'NUVAMA': 'NUVAMA',        // Nuvama Wealth
  'GEOJIT': 'GEOJITFSL',     // Geojit
  'UTIAMC': 'UTIAMC',        // UTI Asset Management
  'NAMIND': 'NAM-INDIA',     // Nippon Life India AMC
  'HDFCAM': 'HDFCAMC',       // HDFC Asset Management
  'PRUSHA': 'PRUDENT',       // Prudent Corporate
  'ANANDR': 'ANANDRATHI',    // Anand Rathi Wealth
  'IIFL':   'IIFL',          // IIFL Finance

  // ─── Consumer Goods, Retail & Food ─────────────────────────────────────────
  'TRENT':  'TRENT',         // Trent
  'AVEUPR': 'DMART',         // Avenue Supermarts (DMart)
  'DMART':  'DMART',         // DMart
  'PAGEIN': 'PAGEIND',       // Page Industries
  'BATAIN': 'BATAINDIA',     // Bata India
  'RELAXO': 'RELAXO',        // Relaxo Footwears
  'VARBEV': 'VBL',           // Varun Beverages
  'VBL':    'VBL',           // Varun Beverages
  'JUBLFO': 'JUBLFOOD',      // Jubilant FoodWorks
  'DEVINT': 'DEVYANI',       // Devyani International
  'RESTAU': 'RBA',           // Restaurant Brands Asia
  'WESTLI': 'WESTLIFE',      // Westlife Foodworld
  'TATACO': 'TATACONSUM',    // Tata Consumer Products
  'DABUR':  'DABUR',         // Dabur India
  'GODCP':  'GODREJCP',      // Godrej Consumer Products
  'GODCON': 'GODREJCP',      // Godrej Consumer Products
  'MARICO': 'MARICO',        // Marico
  'COLPAL': 'COLPAL',        // Colgate-Palmolive
  'BRITAN': 'BRITANNIA',     // Britannia Industries
  'EMAMIL': 'EMAMILTD',      // Emami Ltd
  'JYOLAB': 'JYOTHYLAB',     // Jyothy Labs
  'BAJCON': 'BAJAJCON',      // Bajaj Consumer
  'PGHH':   'PGHH',          // P&G Hygiene & Health
  'GILLET': 'GILLETTE',      // Gillette India

  // ─── Automobiles & Auto Ancillaries ────────────────────────────────────────
  'BHARAT': 'BHARATFORG',    // Bharat Forge
  'MOTSUM': 'MOTHERSON',     // Samvardhana Motherson
  'SAMMOT': 'MOTHERSON',     // Samvardhana Motherson
  'MOTHER': 'MOTHERSON',     // Motherson
  'BOSCH':  'BOSCHLTD',      // Bosch
  'MRF':    'MRF',           // MRF
  'BALIND': 'BALKRISIND',    // Balkrishna Industries
  'APOTYR': 'APOLLOTYRE',    // Apollo Tyres
  'EXIIND': 'EXIDEIND',      // Exide Industries
  'AMARAJ': 'ARE&M',         // Amara Raja Energy & Mobility
  'ENDURA': 'ENDURANCE',     // Endurance Technologies
  'CRAFTS': 'CRAFTSMAN',     // Craftsman Automation
  'SUPRAJ': 'SUPRAJIT',      // Suprajit Engineering
  'VARROC': 'VARROC',        // Varroc Engineering
  'PRICOL': 'PRICOL',        // Pricol
  'JAMNAA': 'JAMNAAUTO',     // Jamna Auto
  'SUBROS': 'SUBROS',        // Subros
  'LUMAXI': 'LUMAXIND',      // Lumax Industries
  'ASAHII': 'ASAHIINDIA',    // Asahi India Glass
  'SANSER': 'SANSERA',       // Sansera Engineering
  'SONACO': 'SONACOMS',      // Sona BLW Precision
  'CEAT':   'CEATLTD',       // CEAT
  'JKTYRE': 'JKTYRE',        // JK Tyre
  'TVSSRI': 'TVSSRICHAK',    // TVS Srichakra
  'TIINDI': 'TIINDIA',       // Tube Investments of India

  // ─── IT, Tech & New Age Internet ───────────────────────────────────────────
  'PERSYS': 'PERSISTENT',    // Persistent Systems
  'COFORG': 'COFORGE',       // Coforge
  'NIITTE': 'COFORGE',       // Coforge (former NIIT Tech)
  'MPHASI': 'MPHASIS',       // Mphasis
  'LTTS':   'LTTS',          // L&T Technology Services
  'LTIM':   'LTIM',          // LTIMindtree
  'LTINFO': 'LTIM',          // LTIMindtree (former L&T Infotech)
  'KPITTE': 'KPITTECH',      // KPIT Technologies
  'TATTEC': 'TATATECH',      // Tata Technologies
  'TATMAT': 'TATATECH',      // Tata Technologies
  'CYIENT': 'CYIENT',        // Cyient
  'TATELX': 'TATAELXSI',     // Tata Elxsi
  'HAPPIS': 'HAPPSTMNDS',    // Happiest Minds
  'LATENT': 'LATENTVIEW',    // Latent View Analytics
  'MASTEK': 'MASTEK',        // Mastek
  'BSOFT':  'BSOFT',         // Birlasoft
  'ZENSAR': 'ZENSARTECH',    // Zensar Technologies
  'SONATA': 'SONATSOFTW',    // Sonata Software
  'INTTEL': 'INTELLECT',     // Intellect Design
  'TANLA':  'TANLA',         // Tanla Platforms
  'ROUTE':  'ROUTE',         // Route Mobile
  'AFFLE':  'AFFLE',         // Affle India
  'MAPMYI': 'MAPMYINDIA',    // CE Info Systems (MapmyIndia)
  'ECLERX': 'ECLERX',        // eClerx Services
  'FSL':    'FSL',           // Firstsource Solutions
  'BLSINT': 'BLS',           // BLS International
  'ZOMATO': 'ZOMATO',        // Zomato
  'PAYTM':  'PAYTM',         // Paytm (One97 Communications)
  'ONE97':  'PAYTM',         // Paytm
  'NYKAA':  'NYKAA',         // Nykaa (FSN E-Commerce)
  'FSNECO': 'NYKAA',         // Nykaa
  'DELHIV': 'DELHIVERY',     // Delhivery

  // ─── Pharma, Healthcare & Hospitals ────────────────────────────────────────
  'LUPIN':  'LUPIN',         // Lupin
  'AUROPH': 'AUROPHARMA',    // Aurobindo Pharma
  'TORPHA': 'TORNTPHARM',    // Torrent Pharmaceuticals
  'ALKEM':  'ALKEM',         // Alkem Laboratories
  'ZYDUS':  'ZYDUSLIFE',     // Zydus Lifesciences
  'CADHEA': 'ZYDUSLIFE',     // Zydus (former Cadila Healthcare)
  'MANPHA': 'MANKIND',       // Mankind Pharma
  'BIOCON': 'BIOCON',        // Biocon
  'GLENMA': 'GLENMARK',      // Glenmark Pharmaceuticals
  'IPCALA': 'IPCALAB',       // IPCA Laboratories
  'LAURUS': 'LAURUSLABS',    // Laurus Labs
  'SYNGEN': 'SYNGENE',       // Syngene International
  'KIMS':   'KIMS',          // Krishna Institute of Medical Sciences
  'RAINBO': 'RAINBOW',       // Rainbow Children's Medicare
  'MEDANT': 'MEDANTA',       // Global Health (Medanta)
  'MAXHEA': 'MAXHEALTH',     // Max Healthcare Institute
  'FORTIS': 'FORTIS',        // Fortis Healthcare
  'NARHRU': 'NH',            // Narayana Hrudayalaya
  'ASTDM':  'ASTERDM',       // Aster DM Healthcare
  'THYROC': 'THYROCARE',     // Thyrocare
  'METROP': 'METROPOLIS',    // Metropolis Healthcare
  'DRLAL':  'LALPATHLAB',    // Dr Lal PathLabs
  'VIJAYA': 'VIJAYA',        // Vijaya Diagnostic
  'POLYME': 'POLYMED',       // Poly Medicure
  'ERISLI': 'ERIS',          // Eris Lifesciences
  'JBCHE':  'JBCHEPHARM',    // J.B. Chemicals & Pharmaceuticals
  'NATCO':  'NATCOPHARM',    // Natco Pharma
  'CAPPOI': 'CAPLIPOINT',    // Caplin Point Laboratories
  'AJANTP': 'AJANTPHARM',    // Ajanta Pharma
  'GLAND':  'GLAND',         // Gland Pharma
  'GRANUL': 'GRANULES',      // Granules India
  'MARKS':  'MARKSANS',      // Marksans Pharma
  'NEULAN': 'NEULANDLAB',    // Neuland Laboratories
  'SUVEN':  'SUVENPHAR',     // Suven Pharmaceuticals
  'PFIZER': 'PFIZER',        // Pfizer India
  'SANOFI': 'SANOFI',        // Sanofi India
  'ABBOT':  'ABBOTINDIA',    // Abbott India
  'GLAXO':  'GLAXO',         // GlaxoSmithKline
  'ASTRAZ': 'ASTRAZEN',      // AstraZeneca India
  'PROCHE': 'PGHL',          // Procter & Gamble Health
  'NOVO':   'NOVARTIND',     // Novartis India

  // ─── Chemicals, Agrochemicals & Fertilizers ────────────────────────────────
  'DEENEW': 'DEEPAKNTR',     // Deepak Nitrite
  'DEENIT': 'DEEPAKNTR',     // Deepak Nitrite
  'CHAMBL': 'CHAMBLFERT',    // Chambal Fertilisers
  'COROMA': 'COROMANDEL',    // Coromandel International
  'GUJFLU': 'FLUOROCHEM',    // Gujarat Fluorochemicals
  'SRF':    'SRF',           // SRF Limited
  'AARIND': 'AARTIIND',      // Aarti Industries
  'ATUL':   'ATUL',          // Atul Ltd
  'VINATI': 'VINATIORGA',    // Vinati Organics
  'NAVIN':  'NAVINFLUOR',    // Navin Fluorine
  'PIIND':  'PIIND',         // PI Industries
  'UPL':    'UPL',           // UPL Limited
  'SUMCHE': 'SUMICHEM',      // Sumitomo Chemical
  'SOLAR':  'SOLARINDS',     // Solar Industries
  'RALLIS': 'RALLIS',        // Rallis India
  'BHARAS': 'BHARATRAS',     // Bharat Rasayan
  'DHANUK': 'DHANUKA',       // Dhanuka Agritech
  'SHARDA': 'SHARDACROP',    // Sharda Cropchem
  'ASTMIC': 'ASTEC',         // Astec LifeSciences
  'INSECT': 'INSECTICID',    // Insecticides India
  'HERANB': 'HERANBA',       // Heranba Industries
  'CHEGLY': 'CHEMPLAST',     // Chemplast Sanmar
  'FINEOR': 'FINEORG',       // Fine Organic Industries
  'CLESCI': 'CLEAN',         // Clean Science and Technology
  'ALKYL':  'ALKYLAMINE',    // Alkyl Amines Chemicals
  'BALAMI': 'BALAMINES',     // Balaji Amines
  'NEOSYM': 'NEOGEN',        // Neogen Chemicals
  'ANUPAM': 'ANURAS',        // Anupam Rasayan
  'AMIORG': 'AMIORG',        // Ami Organics
  'TATACH': 'TATACHEM',      // Tata Chemicals
  'GUJALK': 'GUJALKALI',     // Gujarat Alkalies

  // ─── Building Materials, Paints, Cables & Pipes ───────────────────────────
  'POLCAB': 'POLYCAB',       // Polycab India
  'HAVELL': 'HAVELLS',       // Havells India
  'PIDIND': 'PIDILITIND',    // Pidilite Industries
  'BERPAI': 'BERGEPAINT',    // Berger Paints
  'INDIA':  'INDIGOPNTS',    // Indigo Paints
  'KANSAI': 'KANSAINER',     // Kansai Nerolac Paints
  'AKZONO': 'AKZOINDIA',     // Akzo Nobel India
  'SHALIM': 'SHALPAINTS',    // Shalimar Paints
  'SIRCA':  'SIRCA',         // Sirca Paints
  'ASTRAL': 'ASTRAL',        // Astral Ltd
  'SUPIND': 'SUPREMEIND',    // Supreme Industries
  'FINPIP': 'FINPIPE',       // Finolex Pipes
  'KAIIND': 'KAJARIACER',    // Kajaria Ceramics
  'CENPU':  'CENTURYPLY',    // Century Plyboards
  'AMBUJA': 'AMBUJACEM',     // Ambuja Cements
  'AMBCE':  'AMBUJACEM',     // Ambuja Cements
  'ACC':    'ACC',           // ACC Limited
  'SHRCEM': 'SHREECEM',      // Shree Cement
  'DALBHA': 'DALBHARAT',     // Dalmia Bharat
  'RAMCEM': 'RAMCOCEM',      // The Ramco Cements
  'JKCEME': 'JKCEMENT',      // JK Cement
  'BIRCOR': 'BIRLACORPN',    // Birla Corporation
  'PRISMC': 'PRISMCEM',      // Prism Johnson
  'INDIAC': 'INDIACEM',      // India Cements
  'STARCE': 'STARCEMENT',    // Star Cement

  // ─── Metals, Mining & Steel ────────────────────────────────────────────────
  'JINDAL': 'JINDALSTEL',    // Jindal Steel & Power
  'SAIL':   'SAIL',          // Steel Authority of India
  'NMDC':   'NMDC',          // NMDC Limited
  'NATALU': 'NATIONALUM',    // National Aluminium
  'HINZIN': 'HINDZINC',      // Hindustan Zinc
  'APLAPO': 'APLAPOLLO',     // APL Apollo Tubes
  'RATNAM': 'RATNAMANI',     // Ratnamani Metals
  'WELCOR': 'WELCORP',       // Welspun Corp
  'JINSAW': 'JINDALSAW',     // Jindal Saw
  'KIRFER': 'KIRLFER',       // Kirloskar Ferrous
  'VEDLIM': 'VEDL',          // Vedanta
  'VEDANT': 'VEDL',          // Vedanta

  // ─── Real Estate & Infrastructure ──────────────────────────────────────────
  'GODPRO': 'GODREJPROP',    // Godrej Properties
  'DLF':    'DLF',           // DLF Limited
  'OBEROI': 'OBEROIRLTY',    // Oberoi Realty
  'PHOENI': 'PHOENIXLTD',    // The Phoenix Mills
  'PRESTI': 'PRESTIGE',      // Prestige Estates
  'BRIENT': 'BRIGADE',       // Brigade Enterprises
  'SOBHA':  'SOBHA',         // Sobha Limited
  'MACPRO': 'LODHA',         // Macrotech Developers (Lodha)
  'SIGMAC': 'SIGNATURE',     // Signatureglobal
  'SUNTEK': 'SUNTECK',       // Sunteck Realty
  'MAHLIF': 'MAHLIFE',       // Mahindra Lifespaces
  'KNRCON': 'KNRCON',        // KNR Constructions
  'PNCINF': 'PNCINFRA',      // PNC Infratech
  'GRINFR': 'GRINFRA',       // G R Infraprojects
  'IRBINF': 'IRB',           // IRB Infrastructure
  'ENGIND': 'ENGINERSIN',    // Engineers India
  'NBCC':   'NBCC',          // NBCC India

  // ─── Defence, Railways, Capital Goods & Aerospace ──────────────────────────
  'HAL':    'HAL',           // Hindustan Aeronautics
  'BEL':    'BEL',           // Bharat Electronics
  'BEML':   'BEML',          // BEML Limited
  'MAZDOC': 'MAZDOCK',       // Mazagon Dock Shipbuilders
  'COCHIN': 'COCHINSHIP',    // Cochin Shipyard
  'IRCTC':  'IRCTC',         // IRCTC
  'CONCOR': 'CONCOR',        // Container Corporation
  'RAILVI': 'RVNL',          // Rail Vikas Nigam
  'IRCON':  'IRCON',         // Ircon International
  'RAILTE': 'RAILTEL',       // RailTel Corporation
  'TITAGA': 'TITAGARH',      // Titagarh Rail Systems
  'TEXRAI': 'TEXRAIL',       // Texmaco Rail & Engineering
  'JUPWAG': 'JWL',           // Jupiter Wagons
  'SIEMEN': 'SIEMENS',       // Siemens India
  'SIELTD': 'SIEMENS',       // Siemens India
  'ABB':    'ABB',           // ABB India
  'ABBIND': 'ABB',           // ABB India
  'CUMIND': 'CUMMINSIND',    // Cummins India
  'CUMMIN': 'CUMMINSIND',    // Cummins India
  'VOLTAS': 'VOLTAS',        // Voltas
  'TRIVEN': 'TRITURBINE',    // Triveni Turbine
  'THERMA': 'THERMAX',       // Thermax
  'AIAENG': 'AIAENG',        // AIA Engineering
  'KIRPNE': 'KIRLPNU',       // Kirloskar Pneumatic
  'ELECON': 'ELECON',        // Elecon Engineering
  'TIMKEN': 'TIMKEN',        // Timken India
  'SKFIND': 'SKFINDIA',      // SKF India
  'SCHIND': 'SCHAEFFLER',    // Schaeffler India
  'GRAPHI': 'GRAPHITE',      // Graphite India
  'HEGLTD': 'HEG',           // HEG Limited
  'CARBOR': 'CARBORUNIV',    // Carborundum Universal
  'GRINDW': 'GRINDWELL',     // Grindwell Norton
  'RHIM':   'RHIM',          // RHI Magnesita
  'VESUVI': 'VESUVIUS',      // Vesuvius India

  // ─── Power, Green Energy & Utilities ───────────────────────────────────────
  'SUZLON': 'SUZLON',        // Suzlon Energy
  'INOXWI': 'INOXWIND',      // Inox Wind
  'NHPC':   'NHPC',          // NHPC Limited
  'SJVN':   'SJVN',          // SJVN Limited
  'TORPOW': 'TORNTPOWER',    // Torrent Power
  'CESC':   'CESC',          // CESC Limited
  'CESCLT': 'CESC',          // CESC Limited
  'JSP':    'JSWENERGY',     // JSW Energy
  'JSWPOW': 'JSWENERGY',     // JSW Energy
  'ADAGRE': 'ADANIGREEN',    // Adani Green Energy
  'ADATRA': 'ADANIENSOL',    // Adani Energy Solutions
  'ADAPOW': 'ADANIPOWER',    // Adani Power
  'ATGL':   'ATGL',          // Adani Total Gas
  'ADWIL':  'AWL',           // Adani Wilmar
  'GAIL':   'GAIL',          // GAIL India
  'PETLNG': 'PETRONET',      // Petronet LNG
  'GUJGAS': 'GUJGASLTD',     // Gujarat Gas
  'INDPET': 'HINDPETRO',     // HPCL
  'MANGAS': 'MGL',           // Mahanagar Gas
  'INDGAS': 'IGL',           // Indraprastha Gas
  'OILIND': 'OIL',           // Oil India
  'CASIND': 'CASTROLIND',    // Castrol India
  'MRPL':   'MRPL',          // Mangalore Refinery

  // ─── Aviation, Media, Logistics & Others ───────────────────────────────────
  'INTAVI': 'INDIGO',        // InterGlobe Aviation (IndiGo)
  'PVRINO': 'PVRINOX',       // PVR INOX
  'ZEEENT': 'ZEEL',          // Zee Entertainment
  'SUNTV':  'SUNTV',         // Sun TV Network
  'DISHTV': 'DISHTV',        // Dish TV
  'NETWOR': 'NETWORK18',     // Network18
  'TV18BR': 'TV18BRDCST',    // TV18 Broadcast
  'NAVNET': 'NAVNETEDUL',    // Navneet Education
  'CAMLIN': 'KOKUYOCAML',    // Kokuyo Camlin
  'DOMS':   'DOMS',          // DOMS Industries
  'FLAIR':  'FLAIR',         // Flair Writing
  'CENTUR': 'CENTURYTEX',    // Century Textiles
  'RAYMON': 'RAYMOND',       // Raymond
  'ARVIND': 'ARVIND',        // Arvind
  'GOKALD': 'GOKEX',         // Gokaldas Exports
  'KPRMIL': 'KPRMILL',       // K.P.R. Mill
  'TRIDEN': 'TRIDENT',       // Trident
  'WELSPU': 'WELSPUNLIV',    // Welspun Living
  'ALOKIN': 'ALOKINDS',      // Alok Industries
  'VARDHM': 'VTL',           // Vardhman Textiles
  'LUXIND': 'LUXIND',        // Lux Industries
  'RUPA':   'RUPA',          // Rupa & Company
  'DOLLAR': 'DOLLAR',        // Dollar Industries
  'SAFARI': 'SAFARI',        // Safari Industries
  'VIPIND': 'VIPIND',        // VIP Industries
  'JISL':   'JISLJALEQS',    // Jain Irrigation
  'TATCOM': 'TATACOMM',      // Tata Communications
  'TATINV': 'TATAINVEST',    // Tata Investment Corp
  'HONAUT': 'HONAUT',        // Honeywell Automation
  '3MIND':  '3MINDIA',       // 3M India
  'ORIENT': 'ORIENTELEC',    // Orient Electric
  'CROMPT': 'CROMPTON',      // Crompton Greaves Consumer
  'BAJELE': 'BAJAJELEC',     // Bajaj Electricals
  'WHIIND': 'WHIRLPOOL',     // Whirlpool of India
  'VGUPOW': 'VGUARD',        // V-Guard Industries
  'BLUSTA': 'BLUESTARCO'     // Blue Star
};

/**
 * 2. MAJOR INDIAN EQUITIES ISIN TO OFFICIAL NSE TICKER REGISTRY
 * Maps standardized ISIN codes (e.g. INE009A01021) to their official NSE symbols & canonical names.
 */
export const ISIN_TO_STOCK_MAP = {
  'INE002A01018': { symbol: 'RELIANCE', name: 'Reliance Industries Limited' },
  'INE009A01021': { symbol: 'INFY', name: 'Infosys Limited' },
  'INE040A01034': { symbol: 'HDFCBANK', name: 'HDFC Bank Limited' },
  'INE467B01029': { symbol: 'TCS', name: 'Tata Consultancy Services Limited' },
  'INE062A01020': { symbol: 'SBIN', name: 'State Bank of India' },
  'INE018A01030': { symbol: 'LT', name: 'Larsen & Toubro Limited' },
  'INE090A01021': { symbol: 'ICICIBANK', name: 'ICICI Bank Limited' },
  'INE397D01024': { symbol: 'BHARTIARTL', name: 'Bharti Airtel Limited' },
  'INE238A01034': { symbol: 'AXISBANK', name: 'Axis Bank Limited' },
  'INE237A01028': { symbol: 'KOTAKBANK', name: 'Kotak Mahindra Bank Limited' },
  'INE155A01022': { symbol: 'TATAMOTORS', name: 'Tata Motors Limited' },
  'INE081A01012': { symbol: 'TATASTEEL', name: 'Tata Steel Limited' },
  'INE030A01027': { symbol: 'HINDUNILVR', name: 'Hindustan Unilever Limited' },
  'INE154A01025': { symbol: 'ITC', name: 'ITC Limited' },
  'INE075A01022': { symbol: 'WIPRO', name: 'Wipro Limited' },
  'INE296A01024': { symbol: 'BAJFINANCE', name: 'Bajaj Finance Limited' },
  'INE918I01018': { symbol: 'BAJAJFINSV', name: 'Bajaj Finserv Limited' },
  'INE101A01026': { symbol: 'M&M', name: 'Mahindra & Mahindra Limited' },
  'INE021A01026': { symbol: 'ASIANPAINT', name: 'Asian Paints Limited' },
  'INE585B01010': { symbol: 'MARUTI', name: 'Maruti Suzuki India Limited' },
  'INE044A01036': { symbol: 'SUNPHARMA', name: 'Sun Pharmaceutical Industries Limited' },
  'INE280A01028': { symbol: 'TITAN', name: 'Titan Company Limited' },
  'INE752E01010': { symbol: 'POWERGRID', name: 'Power Grid Corporation of India Limited' },
  'INE733E01010': { symbol: 'NTPC', name: 'NTPC Limited' },
  'INE522F01014': { symbol: 'COALINDIA', name: 'Coal India Limited' },
  'INE481G01011': { symbol: 'ULTRACEMCO', name: 'UltraTech Cement Limited' },
  'INE239A01016': { symbol: 'NESTLEIND', name: 'Nestle India Limited' },
  'INE047A01021': { symbol: 'GRASIM', name: 'Grasim Industries Limited' },
  'INE742F01042': { symbol: 'ADANIPORTS', name: 'Adani Ports and Special Economic Zone Limited' },
  'INE423A01024': { symbol: 'ADANIENT', name: 'Adani Enterprises Limited' },
  'INE669C01036': { symbol: 'TECHM', name: 'Tech Mahindra Limited' },
  'INE860A01027': { symbol: 'HCLTECH', name: 'HCL Technologies Limited' },
  'INE361B01024': { symbol: 'DIVISLAB', name: 'Divi\'s Laboratories Limited' },
  'INE089A01023': { symbol: 'DRREDDY', name: 'Dr. Reddy\'s Laboratories Limited' },
  'INE437A01024': { symbol: 'APOLLOHOSP', name: 'Apollo Hospitals Enterprise Limited' },
  'INE917I01010': { symbol: 'BAJAJ-AUTO', name: 'Bajaj Auto Limited' },
  'INE066A01013': { symbol: 'EICHERMOT', name: 'Eicher Motors Limited' },
  'INE158A01026': { symbol: 'HEROMOTOCO', name: 'Hero MotoCorp Limited' },
  'INE029A01011': { symbol: 'BPCL', name: 'Bharat Petroleum Corporation Limited' },
  'INE242A01010': { symbol: 'IOC', name: 'Indian Oil Corporation Limited' },
  'INE213A01029': { symbol: 'ONGC', name: 'Oil and Natural Gas Corporation Limited' },
  'INE038A01020': { symbol: 'HINDALCO', name: 'Hindalco Industries Limited' },
  'INE019A01038': { symbol: 'JSWSTEEL', name: 'JSW Steel Limited' },
  'INE245A01021': { symbol: 'TATAPOWER', name: 'Tata Power Company Limited' },
  'INE257A01026': { symbol: 'BHEL', name: 'Bharat Heavy Electricals Limited' },
  'INE059A01026': { symbol: 'CIPLA', name: 'Cipla Limited' },
  'INE028A01039': { symbol: 'BANKBARODA', name: 'Bank of Baroda' },
  'INE160A01022': { symbol: 'PNB', name: 'Punjab National Bank' },
  'INE476A01014': { symbol: 'CANBK', name: 'Canara Bank' },
  'INE171A01029': { symbol: 'FEDERALBNK', name: 'The Federal Bank Limited' },
  'INE095A01012': { symbol: 'INDUSINDBK', name: 'IndusInd Bank Limited' },
  'INE092T01019': { symbol: 'IDFCFIRSTB', name: 'IDFC First Bank Limited' },
  'INE528G01035': { symbol: 'YESBANK', name: 'Yes Bank Limited' },
  'INE758T01015': { symbol: 'ZOMATO', name: 'Zomato Limited' },
  'INE982J01020': { symbol: 'PAYTM', name: 'One97 Communications Limited (Paytm)' },
  'INE388Y01029': { symbol: 'NYKAA', name: 'FSN E-Commerce Ventures Limited (Nykaa)' },
  'INE148I01020': { symbol: 'DELHIVERY', name: 'Delhivery Limited' },
  'INE455K01017': { symbol: 'POLYCAB', name: 'Polycab India Limited' },
  'INE176B01034': { symbol: 'HAVELLS', name: 'Havells India Limited' },
  'INE318A01026': { symbol: 'PIDILITIND', name: 'Pidilite Industries Limited' },
  'INE463A01038': { symbol: 'BERGEPAINT', name: 'Berger Paints India Limited' },
  'INE003A01024': { symbol: 'SIEMENS', name: 'Siemens Limited' },
  'INE117A01022': { symbol: 'ABB', name: 'ABB India Limited' },
  'INE299A01018': { symbol: 'CUMMINSIND', name: 'Cummins India Limited' },
  'INE226A01021': { symbol: 'VOLTAS', name: 'Voltas Limited' },
  'INE192A01025': { symbol: 'TATACONSUM', name: 'Tata Consumer Products Limited' },
  'INE016A01026': { symbol: 'DABUR', name: 'Dabur India Limited' },
  'INE102D01028': { symbol: 'GODREJCP', name: 'Godrej Consumer Products Limited' },
  'INE196A01026': { symbol: 'MARICO', name: 'Marico Limited' },
  'INE182A01018': { symbol: 'COLPAL', name: 'Colgate-Palmolive (India) Limited' },
  'INE216A01030': { symbol: 'BRITANNIA', name: 'Britannia Industries Limited' },
  'INE200M01021': { symbol: 'VBL', name: 'Varun Beverages Limited' },
  'INE646L01027': { symbol: 'INDIGO', name: 'InterGlobe Aviation Limited' },
  'INE335Y01020': { symbol: 'IRCTC', name: 'Indian Railway Catering and Tourism Corporation' },
  'INE111A01025': { symbol: 'CONCOR', name: 'Container Corporation of India Limited' },
  'INE066F01012': { symbol: 'HAL', name: 'Hindustan Aeronautics Limited' },
  'INE263A01024': { symbol: 'BEL', name: 'Bharat Electronics Limited' },
  'INE258A01016': { symbol: 'BEML', name: 'BEML Limited' },
  'INE249Z01012': { symbol: 'MAZDOCK', name: 'Mazagon Dock Shipbuilders Limited' },
  'INE704P01017': { symbol: 'COCHINSHIP', name: 'Cochin Shipyard Limited' },
  'INE465A01025': { symbol: 'BHARATFORG', name: 'Bharat Forge Limited' },
  'INE775A01035': { symbol: 'MOTHERSON', name: 'Samvardhana Motherson International Limited' },
  'INE323A01026': { symbol: 'BOSCHLTD', name: 'Bosch Limited' },
  'INE883A01011': { symbol: 'MRF', name: 'MRF Limited' },
  'INE787D01026': { symbol: 'BALKRISIND', name: 'Balkrishna Industries Limited' },
  'INE438A01022': { symbol: 'APOLLOTYRE', name: 'Apollo Tyres Limited' },
  'INE302A01020': { symbol: 'EXIDEIND', name: 'Exide Industries Limited' },
  'INE885A01032': { symbol: 'ARE&M', name: 'Amara Raja Energy & Mobility Limited' },
  'INE115A01026': { symbol: 'LICHSGFIN', name: 'LIC Housing Finance Limited' },
  'INE498L01015': { symbol: 'LTF', name: 'L&T Finance Limited' },
  'INE121A01024': { symbol: 'CHOLAFIN', name: 'Cholamandalam Investment and Finance Company' },
  'INE414G01012': { symbol: 'MUTHOOTFIN', name: 'Muthoot Finance Limited' },
  'INE522D01027': { symbol: 'MANAPPURAM', name: 'Manappuram Finance Limited' },
  'INE134E01011': { symbol: 'PFC', name: 'Power Finance Corporation Limited' },
  'INE020B01018': { symbol: 'RECLTD', name: 'REC Limited' },
  'INE202E01016': { symbol: 'IREDA', name: 'Indian Renewable Energy Development Agency' },
  'INE758E01017': { symbol: 'JIOFIN', name: 'Jio Financial Services Limited' },
  'INE180A01020': { symbol: 'MFSL', name: 'Max Financial Services Limited' },
  'INE123W01016': { symbol: 'SBILIFE', name: 'SBI Life Insurance Company Limited' },
  'INE795G01014': { symbol: 'HDFCLIFE', name: 'HDFC Life Insurance Company Limited' },
  'INE726G01019': { symbol: 'ICICIPRULI', name: 'ICICI Prudential Life Insurance Company' },
  'INE765G01017': { symbol: 'ICICIGI', name: 'ICICI Lombard General Insurance Company' },
  'INE324A01024': { symbol: 'LICI', name: 'Life Insurance Corporation of India' },
  'INE575P01011': { symbol: 'STARHEALTH', name: 'Star Health and Allied Insurance Company' },
  'INE849A01020': { symbol: 'TRENT', name: 'Trent Limited' },
  'INE192R01011': { symbol: 'DMART', name: 'Avenue Supermarts Limited (DMart)' },
  'INE761H01022': { symbol: 'PAGEIND', name: 'Page Industries Limited' },
  'INE176A01028': { symbol: 'BATAINDIA', name: 'Bata India Limited' },
  'INE180R01018': { symbol: 'JUBLFOOD', name: 'Jubilant FoodWorks Limited' },
  'INE326A01037': { symbol: 'LUPIN', name: 'Lupin Limited' },
  'INE406A01037': { symbol: 'AUROPHARMA', name: 'Aurobindo Pharma Limited' },
  'INE685A01028': { symbol: 'TORNTPHARM', name: 'Torrent Pharmaceuticals Limited' },
  'INE540L01014': { symbol: 'ALKEM', name: 'Alkem Laboratories Limited' },
  'INE010B01027': { symbol: 'ZYDUSLIFE', name: 'Zydus Lifesciences Limited' },
  'INE634S01028': { symbol: 'MANKIND', name: 'Mankind Pharma Limited' },
  'INE376G01013': { symbol: 'BIOCON', name: 'Biocon Limited' },
  'INE935A01035': { symbol: 'GLENMARK', name: 'Glenmark Pharmaceuticals Limited' },
  'INE571A01038': { symbol: 'IPCALAB', name: 'IPCA Laboratories Limited' },
  'INE947Q01028': { symbol: 'LAURUSLABS', name: 'Laurus Labs Limited' },
  'INE398R01022': { symbol: 'SYNGENE', name: 'Syngene International Limited' },
  'INE262H01013': { symbol: 'PERSISTENT', name: 'Persistent Systems Limited' },
  'INE591G01017': { symbol: 'COFORGE', name: 'Coforge Limited' },
  'INE356A01018': { symbol: 'MPHASIS', name: 'Mphasis Limited' },
  'INE672K01025': { symbol: 'LTTS', name: 'L&T Technology Services Limited' },
  'INE214T01019': { symbol: 'LTIM', name: 'LTIMindtree Limited' },
  'INE04NK01011': { symbol: 'KPITTECH', name: 'KPIT Technologies Limited' },
  'INE142Z01019': { symbol: 'TATATECH', name: 'Tata Technologies Limited' },
  'INE643A01025': { symbol: 'CYIENT', name: 'Cyient Limited' },
  'INE670A01012': { symbol: 'TATAELXSI', name: 'Tata Elxsi Limited' },
  'INE043D01016': { symbol: 'SUZLON', name: 'Suzlon Energy Limited' },
  'INE066P01011': { symbol: 'INOXWIND', name: 'Inox Wind Limited' },
  'INE288B01029': { symbol: 'DEEPAKNTR', name: 'Deepak Nitrite Limited' },
  'INE647O01011': { symbol: 'SRF', name: 'SRF Limited' },
  'INE769A01020': { symbol: 'AARTIIND', name: 'Aarti Industries Limited' },
  'INE100A01010': { symbol: 'ATUL', name: 'Atul Limited' },
  'INE410B01037': { symbol: 'VINATIORGA', name: 'Vinati Organics Limited' },
  'INE048G01026': { symbol: 'NAVINFLUOR', name: 'Navin Fluorine International Limited' },
  'INE603J01030': { symbol: 'PIIND', name: 'PI Industries Limited' },
  'INE628A01036': { symbol: 'UPL', name: 'UPL Limited' },
  'INE343H01029': { symbol: 'SOLARINDS', name: 'Solar Industries India Limited' },
  'INE006I01046': { symbol: 'ASTRAL', name: 'Astral Limited' },
  'INE578A01017': { symbol: 'SUPREMEIND', name: 'Supreme Industries Limited' },
  'INE455A01022': { symbol: 'KAJARIACER', name: 'Kajaria Ceramics Limited' },
  'INE079A01024': { symbol: 'AMBUJACEM', name: 'Ambuja Cements Limited' },
  'INE012A01025': { symbol: 'ACC', name: 'ACC Limited' },
  'INE070A01015': { symbol: 'SHREECEM', name: 'Shree Cement Limited' },
  'INE00R701025': { symbol: 'DALBHARAT', name: 'Dalmia Bharat Limited' },
  'INE785M01013': { symbol: 'JKCEMENT', name: 'JK Cement Limited' },
  'INE749A01030': { symbol: 'JINDALSTEL', name: 'Jindal Steel & Power Limited' },
  'INE114A01011': { symbol: 'SAIL', name: 'Steel Authority of India Limited' },
  'INE584A01023': { symbol: 'NMDC', name: 'NMDC Limited' },
  'INE139A01034': { symbol: 'NATIONALUM', name: 'National Aluminium Company Limited' },
  'INE267A01025': { symbol: 'HINDZINC', name: 'Hindustan Zinc Limited' },
  'INE702C01027': { symbol: 'APLAPOLLO', name: 'APL Apollo Tubes Limited' },
  'INE205A01025': { symbol: 'VEDL', name: 'Vedanta Limited' },
  'INE484J01027': { symbol: 'GODREJPROP', name: 'Godrej Properties Limited' },
  'INE271C01023': { symbol: 'DLF', name: 'DLF Limited' },
  'INE093I01010': { symbol: 'OBEROIRLTY', name: 'Oberoi Realty Limited' },
  'INE211B01039': { symbol: 'PHOENIXLTD', name: 'The Phoenix Mills Limited' },
  'INE411H01032': { symbol: 'RVNL', name: 'Rail Vikas Nigam Limited' },
  'INE562Z01011': { symbol: 'IRCON', name: 'Ircon International Limited' },
  'INE073L01015': { symbol: 'RAILTEL', name: 'RailTel Corporation of India Limited' },
  'INE615H01020': { symbol: 'TITAGARH', name: 'Titagarh Rail Systems Limited' },
  'INE813H01021': { symbol: 'NHPC', name: 'NHPC Limited' },
  'INE002L01015': { symbol: 'SJVN', name: 'SJVN Limited' },
  'INE814H01011': { symbol: 'TORNTPOWER', name: 'Torrent Power Limited' },
  'INE486A01021': { symbol: 'CESC', name: 'CESC Limited' },
  'INE121E01018': { symbol: 'JSWENERGY', name: 'JSW Energy Limited' },
  'INE364U01010': { symbol: 'ADANIGREEN', name: 'Adani Green Energy Limited' },
  'INE931S01010': { symbol: 'ADANIENSOL', name: 'Adani Energy Solutions Limited' },
  'INE814A01012': { symbol: 'ADANIPOWER', name: 'Adani Power Limited' },
  'INE399G01023': { symbol: 'ATGL', name: 'Adani Total Gas Limited' },
  'INE699H01024': { symbol: 'AWL', name: 'Adani Wilmar Limited' },
  'INE129A01019': { symbol: 'GAIL', name: 'GAIL (India) Limited' },
  'INE348B01021': { symbol: 'PETRONET', name: 'Petronet LNG Limited' },
  'INE844O01030': { symbol: 'GUJGASLTD', name: 'Gujarat Gas Limited' },
  'INE094A01015': { symbol: 'HINDPETRO', name: 'Hindustan Petroleum Corporation Limited' },
  'INE002S01010': { symbol: 'MGL', name: 'Mahanagar Gas Limited' },
  'INE203G01027': { symbol: 'IGL', name: 'Indraprastha Gas Limited' },
  'INE274J01014': { symbol: 'OIL', name: 'Oil India Limited' },
  'INE735W01017': { symbol: 'CDSL', name: 'Central Depository Services (India) Limited' },
  'INE118H01025': { symbol: 'BSE', name: 'BSE Limited' },
  'INE745G01035': { symbol: 'MCX', name: 'Multi Commodity Exchange of India Limited' },
  'INE596I01012': { symbol: 'CAMS', name: 'Computer Age Management Services Limited' },
  'INE138Y01010': { symbol: 'KFINTECH', name: 'KFin Technologies Limited' },
  'INE732I01013': { symbol: 'ANGELONE', name: 'Angel One Limited' },
  'INE338I01027': { symbol: 'MOTILALOFS', name: 'Motilal Oswal Financial Services Limited' },
  'INE298J01013': { symbol: 'NAM-INDIA', name: 'Nippon Life India Asset Management Limited' },
  'INE127D01025': { symbol: 'HDFCAMC', name: 'HDFC Asset Management Company Limited' },
  'INE179A01014': { symbol: 'PGHH', name: 'Procter & Gamble Hygiene and Health Care Limited' },
  'INE151A01013': { symbol: 'TATACOMM', name: 'Tata Communications Limited' },
  'INE672A01018': { symbol: 'TATAINVEST', name: 'Tata Investment Corporation Limited' }
};

/**
 * 3. CANONICAL COMPANY ALIASES & KEYWORD LOOKUP
 * Curated keywords mapping common informal names or company descriptions to official NSE tickers.
 */
export const COMPANY_NAME_KEYWORDS = [
  { match: ['infosys', 'infy', 'infotech'], symbol: 'INFY', name: 'Infosys Limited' },
  { match: ['hdfc bank', 'housing development finance corp bank'], symbol: 'HDFCBANK', name: 'HDFC Bank Limited' },
  { match: ['reliance', 'ril', 'reliance ind', 'reliance industries'], symbol: 'RELIANCE', name: 'Reliance Industries Limited' },
  { match: ['tata consultancy', 'tcs'], symbol: 'TCS', name: 'Tata Consultancy Services Limited' },
  { match: ['state bank of india', 'sbi', 'staban'], symbol: 'SBIN', name: 'State Bank of India' },
  { match: ['larsen & toubro', 'larsen and toubro', 'l&t', 'l and t', 'lartou'], symbol: 'LT', name: 'Larsen & Toubro Limited' },
  { match: ['icici bank'], symbol: 'ICICIBANK', name: 'ICICI Bank Limited' },
  { match: ['bharti airtel', 'airtel'], symbol: 'BHARTIARTL', name: 'Bharti Airtel Limited' },
  { match: ['axis bank', 'uti bank'], symbol: 'AXISBANK', name: 'Axis Bank Limited' },
  { match: ['kotak mahindra', 'kotak bank'], symbol: 'KOTAKBANK', name: 'Kotak Mahindra Bank Limited' },
  { match: ['tata motors'], symbol: 'TATAMOTORS', name: 'Tata Motors Limited' },
  { match: ['tata steel'], symbol: 'TATASTEEL', name: 'Tata Steel Limited' },
  { match: ['hindustan unilever', 'hul'], symbol: 'HINDUNILVR', name: 'Hindustan Unilever Limited' },
  { match: ['itc limited', 'itc ltd', 'itc'], symbol: 'ITC', name: 'ITC Limited' },
  { match: ['wipro'], symbol: 'WIPRO', name: 'Wipro Limited' },
  { match: ['bajaj finance'], symbol: 'BAJFINANCE', name: 'Bajaj Finance Limited' },
  { match: ['bajaj finserv'], symbol: 'BAJAJFINSV', name: 'Bajaj Finserv Limited' },
  { match: ['mahindra & mahindra', 'mahindra and mahindra', 'm&m', 'm & m'], symbol: 'M&M', name: 'Mahindra & Mahindra Limited' },
  { match: ['asian paints', 'asian paint'], symbol: 'ASIANPAINT', name: 'Asian Paints Limited' },
  { match: ['maruti suzuki', 'maruti'], symbol: 'MARUTI', name: 'Maruti Suzuki India Limited' },
  { match: ['sun pharma', 'sun pharmaceutical'], symbol: 'SUNPHARMA', name: 'Sun Pharmaceutical Industries Limited' },
  { match: ['titan company', 'titan ind', 'titan'], symbol: 'TITAN', name: 'Titan Company Limited' },
  { match: ['power grid corp', 'powergrid', 'power grid'], symbol: 'POWERGRID', name: 'Power Grid Corporation of India Limited' },
  { match: ['ntpc'], symbol: 'NTPC', name: 'NTPC Limited' },
  { match: ['coal india'], symbol: 'COALINDIA', name: 'Coal India Limited' },
  { match: ['ultratech cement', 'ultra tech'], symbol: 'ULTRACEMCO', name: 'UltraTech Cement Limited' },
  { match: ['nestle india', 'nestle'], symbol: 'NESTLEIND', name: 'Nestle India Limited' },
  { match: ['grasim industries', 'grasim'], symbol: 'GRASIM', name: 'Grasim Industries Limited' },
  { match: ['adani ports', 'mundra port'], symbol: 'ADANIPORTS', name: 'Adani Ports and Special Economic Zone Limited' },
  { match: ['adani enterprises'], symbol: 'ADANIENT', name: 'Adani Enterprises Limited' },
  { match: ['adani green'], symbol: 'ADANIGREEN', name: 'Adani Green Energy Limited' },
  { match: ['adani energy', 'adani transmission'], symbol: 'ADANIENSOL', name: 'Adani Energy Solutions Limited' },
  { match: ['adani power'], symbol: 'ADANIPOWER', name: 'Adani Power Limited' },
  { match: ['adani total gas'], symbol: 'ATGL', name: 'Adani Total Gas Limited' },
  { match: ['adani wilmar'], symbol: 'AWL', name: 'Adani Wilmar Limited' },
  { match: ['tech mahindra'], symbol: 'TECHM', name: 'Tech Mahindra Limited' },
  { match: ['hcl technologies', 'hcl tech'], symbol: 'HCLTECH', name: 'HCL Technologies Limited' },
  { match: ['divis laboratories', 'divi laboratories', 'divis lab'], symbol: 'DIVISLAB', name: 'Divi\'s Laboratories Limited' },
  { match: ['dr reddy', 'dr reddys'], symbol: 'DRREDDY', name: 'Dr. Reddy\'s Laboratories Limited' },
  { match: ['apollo hospitals', 'apollo hospital'], symbol: 'APOLLOHOSP', name: 'Apollo Hospitals Enterprise Limited' },
  { match: ['bajaj auto'], symbol: 'BAJAJ-AUTO', name: 'Bajaj Auto Limited' },
  { match: ['eicher motors'], symbol: 'EICHERMOT', name: 'Eicher Motors Limited' },
  { match: ['hero motocorp', 'hero honda'], symbol: 'HEROMOTOCO', name: 'Hero MotoCorp Limited' },
  { match: ['bharat petroleum', 'bpcl'], symbol: 'BPCL', name: 'Bharat Petroleum Corporation Limited' },
  { match: ['indian oil', 'ioc'], symbol: 'IOC', name: 'Indian Oil Corporation Limited' },
  { match: ['oil and natural gas', 'ongc'], symbol: 'ONGC', name: 'Oil and Natural Gas Corporation Limited' },
  { match: ['hindalco industries', 'hindalco'], symbol: 'HINDALCO', name: 'Hindalco Industries Limited' },
  { match: ['jsw steel'], symbol: 'JSWSTEEL', name: 'JSW Steel Limited' },
  { match: ['jsw energy'], symbol: 'JSWENERGY', name: 'JSW Energy Limited' },
  { match: ['tata power'], symbol: 'TATAPOWER', name: 'Tata Power Company Limited' },
  { match: ['bharat heavy electricals', 'bhel'], symbol: 'BHEL', name: 'Bharat Heavy Electricals Limited' },
  { match: ['cipla'], symbol: 'CIPLA', name: 'Cipla Limited' },
  { match: ['bank of baroda', 'bob'], symbol: 'BANKBARODA', name: 'Bank of Baroda' },
  { match: ['punjab national bank', 'pnb'], symbol: 'PNB', name: 'Punjab National Bank' },
  { match: ['canara bank'], symbol: 'CANBK', name: 'Canara Bank' },
  { match: ['federal bank'], symbol: 'FEDERALBNK', name: 'The Federal Bank Limited' },
  { match: ['indusind bank'], symbol: 'INDUSINDBK', name: 'IndusInd Bank Limited' },
  { match: ['idfc first bank', 'idfc bank'], symbol: 'IDFCFIRSTB', name: 'IDFC First Bank Limited' },
  { match: ['yes bank'], symbol: 'YESBANK', name: 'Yes Bank Limited' },
  { match: ['zomato'], symbol: 'ZOMATO', name: 'Zomato Limited' },
  { match: ['paytm', 'one97 communications'], symbol: 'PAYTM', name: 'One97 Communications Limited (Paytm)' },
  { match: ['nykaa', 'fsn e-commerce'], symbol: 'NYKAA', name: 'FSN E-Commerce Ventures Limited (Nykaa)' },
  { match: ['delhivery'], symbol: 'DELHIVERY', name: 'Delhivery Limited' },
  { match: ['polycab india', 'polycab'], symbol: 'POLYCAB', name: 'Polycab India Limited' },
  { match: ['havells india', 'havells'], symbol: 'HAVELLS', name: 'Havells India Limited' },
  { match: ['pidilite industries', 'pidilite', 'fevicol'], symbol: 'PIDILITIND', name: 'Pidilite Industries Limited' },
  { match: ['berger paints', 'berger paint'], symbol: 'BERGEPAINT', name: 'Berger Paints India Limited' },
  { match: ['siemens'], symbol: 'SIEMENS', name: 'Siemens Limited' },
  { match: ['abb india', 'abb'], symbol: 'ABB', name: 'ABB India Limited' },
  { match: ['cummins india', 'cummins'], symbol: 'CUMMINSIND', name: 'Cummins India Limited' },
  { match: ['voltas'], symbol: 'VOLTAS', name: 'Voltas Limited' },
  { match: ['tata consumer products', 'tata consumer', 'tata tea'], symbol: 'TATACONSUM', name: 'Tata Consumer Products Limited' },
  { match: ['dabur india', 'dabur'], symbol: 'DABUR', name: 'Dabur India Limited' },
  { match: ['godrej consumer products', 'godrej consumer'], symbol: 'GODREJCP', name: 'Godrej Consumer Products Limited' },
  { match: ['godrej properties'], symbol: 'GODREJPROP', name: 'Godrej Properties Limited' },
  { match: ['marico'], symbol: 'MARICO', name: 'Marico Limited' },
  { match: ['colgate palmolive', 'colgate'], symbol: 'COLPAL', name: 'Colgate-Palmolive (India) Limited' },
  { match: ['britannia industries', 'britannia'], symbol: 'BRITANNIA', name: 'Britannia Industries Limited' },
  { match: ['varun beverages'], symbol: 'VBL', name: 'Varun Beverages Limited' },
  { match: ['interglobe aviation', 'indigo airline', 'indigo'], symbol: 'INDIGO', name: 'InterGlobe Aviation Limited' },
  { match: ['irctc', 'indian railway catering'], symbol: 'IRCTC', name: 'Indian Railway Catering and Tourism Corporation' },
  { match: ['hindustan aeronautics', 'hal'], symbol: 'HAL', name: 'Hindustan Aeronautics Limited' },
  { match: ['bharat electronics', 'bel'], symbol: 'BEL', name: 'Bharat Electronics Limited' },
  { match: ['mazagon dock', 'mazdock'], symbol: 'MAZDOCK', name: 'Mazagon Dock Shipbuilders Limited' },
  { match: ['cochin shipyard'], symbol: 'COCHINSHIP', name: 'Cochin Shipyard Limited' },
  { match: ['bharat forge'], symbol: 'BHARATFORG', name: 'Bharat Forge Limited' },
  { match: ['motherson sumi', 'samvardhana motherson', 'motherson'], symbol: 'MOTHERSON', name: 'Samvardhana Motherson International' },
  { match: ['bosch'], symbol: 'BOSCHLTD', name: 'Bosch Limited' },
  { match: ['mrf tyres', 'mrf'], symbol: 'MRF', name: 'MRF Limited' },
  { match: ['balkrishna industries'], symbol: 'BALKRISIND', name: 'Balkrishna Industries Limited' },
  { match: ['apollo tyres', 'apollo tyre'], symbol: 'APOLLOTYRE', name: 'Apollo Tyres Limited' },
  { match: ['exide industries', 'exide'], symbol: 'EXIDEIND', name: 'Exide Industries Limited' },
  { match: ['amara raja'], symbol: 'ARE&M', name: 'Amara Raja Energy & Mobility Limited' },
  { match: ['lic housing finance'], symbol: 'LICHSGFIN', name: 'LIC Housing Finance Limited' },
  { match: ['l&t finance', 'lt finance'], symbol: 'LTF', name: 'L&T Finance Limited' },
  { match: ['cholamandalam investment', 'cholamandalam finance', 'cholafin'], symbol: 'CHOLAFIN', name: 'Cholamandalam Investment' },
  { match: ['muthoot finance'], symbol: 'MUTHOOTFIN', name: 'Muthoot Finance Limited' },
  { match: ['manappuram finance'], symbol: 'MANAPPURAM', name: 'Manappuram Finance Limited' },
  { match: ['power finance corp', 'pfc'], symbol: 'PFC', name: 'Power Finance Corporation Limited' },
  { match: ['rec limited', 'rural electrification corp', 'rec ltd'], symbol: 'RECLTD', name: 'REC Limited' },
  { match: ['ireda'], symbol: 'IREDA', name: 'Indian Renewable Energy Development Agency' },
  { match: ['jio financial services', 'jio financial', 'jio finance'], symbol: 'JIOFIN', name: 'Jio Financial Services Limited' },
  { match: ['max financial services', 'max financial'], symbol: 'MFSL', name: 'Max Financial Services Limited' },
  { match: ['sbi life insurance', 'sbi life'], symbol: 'SBILIFE', name: 'SBI Life Insurance Company Limited' },
  { match: ['hdfc life insurance', 'hdfc life'], symbol: 'HDFCLIFE', name: 'HDFC Life Insurance Company Limited' },
  { match: ['icici prudential life', 'icici pru life'], symbol: 'ICICIPRULI', name: 'ICICI Prudential Life Insurance' },
  { match: ['icici lombard'], symbol: 'ICICIGI', name: 'ICICI Lombard General Insurance' },
  { match: ['life insurance corporation', 'lic of india', 'lic'], symbol: 'LICI', name: 'Life Insurance Corporation of India' },
  { match: ['star health'], symbol: 'STARHEALTH', name: 'Star Health and Allied Insurance' },
  { match: ['trent'], symbol: 'TRENT', name: 'Trent Limited' },
  { match: ['avenue supermarts', 'dmart'], symbol: 'DMART', name: 'Avenue Supermarts Limited (DMart)' },
  { match: ['page industries', 'jockey'], symbol: 'PAGEIND', name: 'Page Industries Limited' },
  { match: ['bata india', 'bata'], symbol: 'BATAINDIA', name: 'Bata India Limited' },
  { match: ['relaxo footwears', 'relaxo'], symbol: 'RELAXO', name: 'Relaxo Footwears Limited' },
  { match: ['jubilant foodworks', 'dominos'], symbol: 'JUBLFOOD', name: 'Jubilant FoodWorks Limited' },
  { match: ['lupin'], symbol: 'LUPIN', name: 'Lupin Limited' },
  { match: ['aurobindo pharma'], symbol: 'AUROPHARMA', name: 'Aurobindo Pharma Limited' },
  { match: ['torrent pharmaceuticals', 'torrent pharma'], symbol: 'TORNTPHARM', name: 'Torrent Pharmaceuticals Limited' },
  { match: ['alkem laboratories', 'alkem'], symbol: 'ALKEM', name: 'Alkem Laboratories Limited' },
  { match: ['zydus lifesciences', 'cadila healthcare', 'zydus'], symbol: 'ZYDUSLIFE', name: 'Zydus Lifesciences Limited' },
  { match: ['mankind pharma', 'mankind'], symbol: 'MANKIND', name: 'Mankind Pharma Limited' },
  { match: ['biocon'], symbol: 'BIOCON', name: 'Biocon Limited' },
  { match: ['glenmark pharmaceuticals', 'glenmark'], symbol: 'GLENMARK', name: 'Glenmark Pharmaceuticals Limited' },
  { match: ['ipca laboratories', 'ipca'], symbol: 'IPCALAB', name: 'IPCA Laboratories Limited' },
  { match: ['laurus labs', 'laurus'], symbol: 'LAURUSLABS', name: 'Laurus Labs Limited' },
  { match: ['syngene international', 'syngene'], symbol: 'SYNGENE', name: 'Syngene International Limited' },
  { match: ['persistent systems', 'persistent'], symbol: 'PERSISTENT', name: 'Persistent Systems Limited' },
  { match: ['coforge', 'niit technologies'], symbol: 'COFORGE', name: 'Coforge Limited' },
  { match: ['mphasis'], symbol: 'MPHASIS', name: 'Mphasis Limited' },
  { match: ['l&t technology services', 'ltts'], symbol: 'LTTS', name: 'L&T Technology Services Limited' },
  { match: ['ltimindtree', 'l&t infotech', 'ltim'], symbol: 'LTIM', name: 'LTIMindtree Limited' },
  { match: ['kpit technologies', 'kpit'], symbol: 'KPITTECH', name: 'KPIT Technologies Limited' },
  { match: ['tata technologies', 'tata tech'], symbol: 'TATATECH', name: 'Tata Technologies Limited' },
  { match: ['cyient'], symbol: 'CYIENT', name: 'Cyient Limited' },
  { match: ['tata elxsi'], symbol: 'TATAELXSI', name: 'Tata Elxsi Limited' },
  { match: ['suzlon energy', 'suzlon'], symbol: 'SUZLON', name: 'Suzlon Energy Limited' },
  { match: ['inox wind'], symbol: 'INOXWIND', name: 'Inox Wind Limited' },
  { match: ['deepak nitrite'], symbol: 'DEEPAKNTR', name: 'Deepak Nitrite Limited' },
  { match: ['srf limited', 'srf'], symbol: 'SRF', name: 'SRF Limited' },
  { match: ['aarti industries'], symbol: 'AARTIIND', name: 'Aarti Industries Limited' },
  { match: ['atul limited', 'atul'], symbol: 'ATUL', name: 'Atul Limited' },
  { match: ['vinati organics'], symbol: 'VINATIORGA', name: 'Vinati Organics Limited' },
  { match: ['navin fluorine'], symbol: 'NAVINFLUOR', name: 'Navin Fluorine International Limited' },
  { match: ['pi industries'], symbol: 'PIIND', name: 'PI Industries Limited' },
  { match: ['upl limited', 'upl'], symbol: 'UPL', name: 'UPL Limited' },
  { match: ['solar industries'], symbol: 'SOLARINDS', name: 'Solar Industries India Limited' },
  { match: ['astral limited', 'astral poly', 'astral pipes'], symbol: 'ASTRAL', name: 'Astral Limited' },
  { match: ['supreme industries'], symbol: 'SUPREMEIND', name: 'Supreme Industries Limited' },
  { match: ['finolex industries', 'finolex pipes'], symbol: 'FINPIPE', name: 'Finolex Industries Limited' },
  { match: ['kajaria ceramics', 'kajaria'], symbol: 'KAJARIACER', name: 'Kajaria Ceramics Limited' },
  { match: ['century plyboards', 'century ply'], symbol: 'CENTURYPLY', name: 'Century Plyboards (India) Limited' },
  { match: ['ambuja cements', 'ambuja cement'], symbol: 'AMBUJACEM', name: 'Ambuja Cements Limited' },
  { match: ['acc limited', 'acc cement'], symbol: 'ACC', name: 'ACC Limited' },
  { match: ['shree cement'], symbol: 'SHREECEM', name: 'Shree Cement Limited' },
  { match: ['dalmia bharat'], symbol: 'DALBHARAT', name: 'Dalmia Bharat Limited' },
  { match: ['ramco cements', 'ramco cement'], symbol: 'RAMCOCEM', name: 'The Ramco Cements Limited' },
  { match: ['jk cement'], symbol: 'JKCEMENT', name: 'JK Cement Limited' },
  { match: ['jindal steel and power', 'jindal steel', 'jspl'], symbol: 'JINDALSTEL', name: 'Jindal Steel & Power Limited' },
  { match: ['steel authority of india', 'sail'], symbol: 'SAIL', name: 'Steel Authority of India Limited' },
  { match: ['nmdc limited', 'nmdc'], symbol: 'NMDC', name: 'NMDC Limited' },
  { match: ['national aluminium', 'nalco'], symbol: 'NATIONALUM', name: 'National Aluminium Company Limited' },
  { match: ['hindustan zinc'], symbol: 'HINDZINC', name: 'Hindustan Zinc Limited' },
  { match: ['apl apollo tubes', 'apl apollo'], symbol: 'APLAPOLLO', name: 'APL Apollo Tubes Limited' },
  { match: ['vedanta limited', 'vedanta', 'sterlite'], symbol: 'VEDL', name: 'Vedanta Limited' },
  { match: ['dlf limited', 'dlf'], symbol: 'DLF', name: 'DLF Limited' },
  { match: ['oberoi realty'], symbol: 'OBEROIRLTY', name: 'Oberoi Realty Limited' },
  { match: ['phoenix mills'], symbol: 'PHOENIXLTD', name: 'The Phoenix Mills Limited' },
  { match: ['prestige estates'], symbol: 'PRESTIGE', name: 'Prestige Estates Projects Limited' },
  { match: ['brigade enterprises', 'brigade'], symbol: 'BRIGADE', name: 'Brigade Enterprises Limited' },
  { match: ['sobha limited', 'sobha'], symbol: 'SOBHA', name: 'Sobha Limited' },
  { match: ['macrotech developers', 'lodha'], symbol: 'LODHA', name: 'Macrotech Developers Limited (Lodha)' },
  { match: ['rail vikas nigam', 'rvnl'], symbol: 'RVNL', name: 'Rail Vikas Nigam Limited' },
  { match: ['ircon international', 'ircon'], symbol: 'IRCON', name: 'Ircon International Limited' },
  { match: ['railtel corporation', 'railtel'], symbol: 'RAILTEL', name: 'RailTel Corporation of India Limited' },
  { match: ['titagarh rail systems', 'titagarh wagons', 'titagarh'], symbol: 'TITAGARH', name: 'Titagarh Rail Systems Limited' },
  { match: ['nhpc limited', 'nhpc'], symbol: 'NHPC', name: 'NHPC Limited' },
  { match: ['sjvn limited', 'sjvn'], symbol: 'SJVN', name: 'SJVN Limited' },
  { match: ['torrent power'], symbol: 'TORNTPOWER', name: 'Torrent Power Limited' },
  { match: ['cesc limited', 'cesc'], symbol: 'CESC', name: 'CESC Limited' },
  { match: ['gail india', 'gail'], symbol: 'GAIL', name: 'GAIL (India) Limited' },
  { match: ['petronet lng', 'petronet'], symbol: 'PETRONET', name: 'Petronet LNG Limited' },
  { match: ['gujarat gas'], symbol: 'GUJGASLTD', name: 'Gujarat Gas Limited' },
  { match: ['hindustan petroleum', 'hpcl'], symbol: 'HINDPETRO', name: 'Hindustan Petroleum Corporation Limited' },
  { match: ['mahanagar gas', 'mgl'], symbol: 'MGL', name: 'Mahanagar Gas Limited' },
  { match: ['indraprastha gas', 'igl'], symbol: 'IGL', name: 'Indraprastha Gas Limited' },
  { match: ['oil india limited', 'oil india'], symbol: 'OIL', name: 'Oil India Limited' },
  { match: ['cdsl', 'central depository'], symbol: 'CDSL', name: 'Central Depository Services (India) Limited' },
  { match: ['bse limited', 'bombay stock exchange'], symbol: 'BSE', name: 'BSE Limited' },
  { match: ['multi commodity exchange', 'mcx'], symbol: 'MCX', name: 'Multi Commodity Exchange of India Limited' },
  { match: ['computer age management', 'cams'], symbol: 'CAMS', name: 'Computer Age Management Services Limited' },
  { match: ['kfin technologies', 'kfin'], symbol: 'KFINTECH', name: 'KFin Technologies Limited' },
  { match: ['angel one', 'angel broking'], symbol: 'ANGELONE', name: 'Angel One Limited' },
  { match: ['motilal oswal'], symbol: 'MOTILALOFS', name: 'Motilal Oswal Financial Services Limited' },
  { match: ['procter & gamble hygiene', 'procter and gamble hygiene', 'p&g hygiene', 'p&g health care', 'pghh'], symbol: 'PGHH', name: 'Procter & Gamble Hygiene and Health Care Limited' },
  { match: ['tata communications', 'vsnl'], symbol: 'TATACOMM', name: 'Tata Communications Limited' },
  { match: ['tata investment'], symbol: 'TATAINVEST', name: 'Tata Investment Corporation Limited' }
];

/**
 * Clean & normalize company strings for robust fuzzy keyword matching.
 * Strips corporate noise suffixes like Ltd, Limited, Pvt, Co, etc.
 */
export function normalizeCompanyText(text) {
  if (!text) return '';
  return String(text)
    .toLowerCase()
    .replace(/\b(limited|ltd|pvt|private|corp|corporation|industries|india|holdings|services|enterprises|co|company|inc|llc)\b/gi, ' ')
    .replace(/[^a-z0-9\s]/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Check if a raw string is a valid Indian ISIN (e.g. INE009A01021 or INF090I01234)
 */
export function isIndianISIN(str) {
  if (!str) return false;
  const clean = String(str).trim().toUpperCase();
  return /^IN[E|F|A-Z0-9]{9}\d$/i.test(clean);
}

/**
 * Guess / resolve stock ticker and metadata by inspecting ALL fields in a spreadsheet row.
 * Handles:
 * 1. Known ICICI Direct broker codes (INFTEC -> INFY, HDFBAN -> HDFCBANK, etc.)
 * 2. ISIN code in any column (INE009A01021 -> INFY)
 * 3. Exact & normalized company name matching (Infosys -> INFY, Reliance -> RELIANCE)
 * 4. Fallback symbol cleaning
 *
 * @param {Object} row - The spreadsheet row object
 * @param {string} fallbackSymbol - Optional fallback if nothing matches
 * @returns {Object} { symbol, companyName, isin, exchange, wasAutoResolved, resolvedFrom, confidence }
 */
export function guessStockFromRow(row, fallbackSymbol = '') {
  if (!row || typeof row !== 'object') {
    return {
      symbol: fallbackSymbol,
      companyName: fallbackSymbol,
      isin: '',
      exchange: 'NSE',
      wasAutoResolved: false,
      resolvedFrom: 'none',
      confidence: 'low'
    };
  }

  // Gather candidate field values from row
  const rowKeys = Object.keys(row);
  const getCell = (...candidateNames) => {
    for (const name of candidateNames) {
      const norm = name.toLowerCase().replace(/[^a-z0-9]/g, '');
      const foundKey = rowKeys.find(k => k.toLowerCase().replace(/[^a-z0-9]/g, '') === norm);
      if (foundKey && row[foundKey] !== undefined && String(row[foundKey]).trim() !== '') {
        return String(row[foundKey]).trim();
      }
    }
    return '';
  };

  const rawSymbol = getCell('Ticker Symbol', 'Stock Code', 'Symbol', 'Ticker', 'Scrip Code', 'Security Code', 'Code', 'Underlying', 'Instrument');
  const rawCompanyName = getCell('Company Name', 'Security Description', 'Stock Name', 'Name', 'Description', 'Security Name', 'Scrip Name', 'Company');
  let rawISIN = getCell('ISIN', 'ISIN Code', 'ISIN No', 'ISIN Number');

  // Check if rawSymbol itself is an ISIN
  if (!rawISIN && isIndianISIN(rawSymbol)) {
    rawISIN = rawSymbol.toUpperCase();
  }

  // Check if any other cell in the row looks like an ISIN
  if (!rawISIN) {
    for (const val of Object.values(row)) {
      if (isIndianISIN(val)) {
        rawISIN = String(val).trim().toUpperCase();
        break;
      }
    }
  }

  // ─── STEP 1: Check ISIN Mapping (Highest Confidence) ────────────────────────
  if (rawISIN && ISIN_TO_STOCK_MAP[rawISIN.toUpperCase()]) {
    const matched = ISIN_TO_STOCK_MAP[rawISIN.toUpperCase()];
    return {
      symbol: matched.symbol,
      companyName: rawCompanyName || matched.name,
      isin: rawISIN.toUpperCase(),
      exchange: 'NSE',
      wasAutoResolved: true,
      originalSymbol: rawSymbol,
      resolvedFrom: 'isin',
      confidence: 'high'
    };
  }

  // ─── STEP 2: Check ICICI Direct / Broker Code Translation ───────────────────
  const cleanSym = String(rawSymbol || '').trim().toUpperCase().replace('.NS', '').replace('.BO', '');
  if (cleanSym && ICICI_TO_NSE_MAP[cleanSym]) {
    const resolvedNse = ICICI_TO_NSE_MAP[cleanSym];
    const canonInfo = Object.values(ISIN_TO_STOCK_MAP).find(x => x.symbol === resolvedNse);
    return {
      symbol: resolvedNse,
      companyName: rawCompanyName || (canonInfo ? canonInfo.name : resolvedNse),
      isin: rawISIN || (Object.keys(ISIN_TO_STOCK_MAP).find(k => ISIN_TO_STOCK_MAP[k].symbol === resolvedNse) || ''),
      exchange: 'NSE',
      wasAutoResolved: true,
      originalSymbol: rawSymbol,
      resolvedFrom: 'broker_code_map',
      confidence: 'high'
    };
  }

  // ─── STEP 3: Company Name & Alias Fuzzy Matching ───────────────────────────
  const searchTexts = [
    rawCompanyName,
    rawSymbol,
    getCell('Security Description'),
    getCell('Description')
  ].filter(Boolean);

  for (const text of searchTexts) {
    const norm = normalizeCompanyText(text);
    if (!norm) continue;

    for (const entry of COMPANY_NAME_KEYWORDS) {
      const isMatch = entry.match.some(keyword => {
        const normKey = normalizeCompanyText(keyword);
        if (!normKey) return false;
        // Exact normalized phrase match or contained word token
        if (norm === normKey) return true;
        if (norm.length >= normKey.length && norm.includes(normKey)) return true;
        // Check if all words of keyword exist in company name
        const keyWords = normKey.split(' ');
        return keyWords.length > 1 && keyWords.every(w => norm.includes(w));
      });

      if (isMatch) {
        return {
          symbol: entry.symbol,
          companyName: rawCompanyName || entry.name,
          isin: rawISIN || (Object.keys(ISIN_TO_STOCK_MAP).find(k => ISIN_TO_STOCK_MAP[k].symbol === entry.symbol) || ''),
          exchange: 'NSE',
          wasAutoResolved: cleanSym !== entry.symbol,
          originalSymbol: rawSymbol,
          resolvedFrom: 'company_name_match',
          confidence: 'high'
        };
      }
    }
  }

  // ─── STEP 4: Standard Clean Fallback ───────────────────────────────────────
  const finalSymbol = cleanSym || normalizeCompanyText(rawCompanyName).replace(/\s+/g, '').toUpperCase().slice(0, 10) || fallbackSymbol || 'STOCK';
  const finalCompanyName = rawCompanyName || finalSymbol;

  return {
    symbol: finalSymbol,
    companyName: finalCompanyName,
    isin: rawISIN || '',
    exchange: 'NSE',
    wasAutoResolved: false,
    originalSymbol: rawSymbol,
    resolvedFrom: 'direct_passthrough',
    confidence: cleanSym ? 'medium' : 'low'
  };
}

/**
 * Online ticker lookup using Yahoo Finance Search strictly filtered for Indian equities.
 * Prevents returning US/foreign ADRs (e.g. INFY on NYQ at $12 USD) which causes wrong prices.
 */
export async function searchNSEEquityOnline(query) {
  if (!query || String(query).trim().length < 2) return null;

  try {
    // 1. Electron IPC Check
    if (typeof window !== 'undefined') {
      const api = window.api || window.electronAPI;
      if (api && api.stocks && typeof api.stocks.search === 'function') {
        const results = await api.stocks.search({ query });
        if (Array.isArray(results) && results.length > 0) {
          const nseMatch = results.find(q => q.symbol && (q.symbol.endsWith('.NS') || q.exchange === 'NSI' || q.exchange === 'NSE'));
          if (nseMatch) {
            return {
              symbol: nseMatch.symbol.replace('.NS', '').replace('.BO', ''),
              name: nseMatch.name,
              exchange: 'NSE'
            };
          }
          const bseMatch = results.find(q => q.symbol && (q.symbol.endsWith('.BO') || q.exchange === 'BSE'));
          if (bseMatch) {
            return {
              symbol: bseMatch.symbol.replace('.NS', '').replace('.BO', ''),
              name: bseMatch.name,
              exchange: 'BSE'
            };
          }
        }
      }
    }

    // 2. Browser Direct Fetch with CORS fallback
    const url = `https://query2.finance.yahoo.com/v1/finance/search?q=${encodeURIComponent(query)}&quotesCount=10&newsCount=0`;
    const res = await fetch(url, {
      headers: {
        'Accept': 'application/json'
      }
    });

    if (res.ok) {
      const json = await res.json();
      const quotes = json.quotes || [];

      // Strictly prioritize Indian equities (.NS first, then .BO)
      const nseQuote = quotes.find(q => q.symbol && (q.symbol.endsWith('.NS') || q.exchange === 'NSI' || q.exchange === 'NSE'));
      if (nseQuote) {
        return {
          symbol: nseQuote.symbol.replace('.NS', '').replace('.BO', ''),
          name: nseQuote.shortname || nseQuote.longname || nseQuote.symbol,
          exchange: 'NSE'
        };
      }

      const bseQuote = quotes.find(q => q.symbol && (q.symbol.endsWith('.BO') || q.exchange === 'BSE'));
      if (bseQuote) {
        return {
          symbol: bseQuote.symbol.replace('.NS', '').replace('.BO', ''),
          name: bseQuote.shortname || bseQuote.longname || bseQuote.symbol,
          exchange: 'BSE'
        };
      }
    }
  } catch (err) {
    // Graceful fallback
  }

  return null;
}

/**
 * Master stock resolver for import rows.
 * Attempts synchronous high-confidence dictionary guessing first;
 * if confidence is low, falls back to online lookup.
 */
export async function resolveStockRowForImport(row, index = 0) {
  const offlineGuess = guessStockFromRow(row, `STOCK_${index + 1}`);

  if (offlineGuess.confidence === 'high') {
    return offlineGuess;
  }

  // If confidence is not high and company name or query is available, try online resolution
  const query = offlineGuess.companyName || offlineGuess.originalSymbol || offlineGuess.symbol;
  if (query && query.length >= 3 && !query.startsWith('STOCK_')) {
    try {
      const onlineResult = await searchNSEEquityOnline(query);
      if (onlineResult && onlineResult.symbol) {
        return {
          ...offlineGuess,
          symbol: onlineResult.symbol,
          companyName: offlineGuess.companyName || onlineResult.name,
          exchange: onlineResult.exchange || 'NSE',
          wasAutoResolved: true,
          resolvedFrom: 'online_search',
          confidence: 'high'
        };
      }
    } catch {}
  }

  return offlineGuess;
}
