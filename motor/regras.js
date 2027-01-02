// Liga cada produto do catálogo aos artigos das lojas, pelo endereço (corredor + nome, sem acentos).
// [corredor, tem de ter, não pode ter, { variante: expressão }]. As variantes são testadas pela ordem indicada.
const BIO = "bio|biologic";
export const REGRAS = {
  // Fruta e legumes
  bananas: ["frut", "^bananas?-", "desidrat|chips|pao|assar|frit|rodel|cong|" + BIO],
  macas: ["frut", "^macas?-", "desidrat|cozid|polpa|saquet|pure", { "Pink Lady": "pink", Gala: "gala", Golden: "golden", Fuji: "fuji", Reineta: "reineta", "Granny Smith": "granny", "Bravo de Esmolfe": "esmolfe", Starking: "starking" }],
  laranjas: ["frut", "^laranjas?-", "sumo|kiwi|pedac|" + BIO], batatas: ["veget|legum", "^batatas?-", "doce|frita|palit|noisette|pre-|cong|gnocchi|salada|rosti|rodel|temper|" + BIO],
  cebolas: ["veget|legum", "^cebolas?-", "frit|cong|pic|cebolinh|desidrat|rodel|" + BIO], alho: ["veget|legum", "^alhos?-", "frances|po-|pic|cong|moid|negro|descasc|" + BIO],
  tomate: ["veget|legum", "^tomate-", "cherry|mini|seco|pelado|cereja"], alface: ["veget|legum", "^alface", "mistura"], cenoura: ["veget|legum", "^cenouras?-", "baby|rala|cong|pal"],
  brocolos: ["veget|legum", "^brocolos?", "cong|" + BIO], "uva-branca": ["frut", "^uvas?-.*branca", "passa"], "uva-rosada": ["frut", "^uvas?-.*(rosad|rosa|vermelh|red)", "passa|branca|preta"],
  "batata-doce": ["veget|legum", "^batata-doce", "frit|cong|palit"], "tomate-mini": ["veget|legum", "^tomate-.*(mini|cherry|cereja)", "seco"], pepino: ["veget|legum", "^pepinos?-", "conserva"],
  "ameixa-vermelha": ["frut", "^ameixas?-", "seca|carococ|desidrat|polpa"], "framboesas-e-mirtilos": ["frut", "^(framboesas?|mirtilos?|mix-frut|frutos-vermelhos)", "cong|desidrat|seeberger|sec|polpa|cenoura|tropica|banana|acai"],
  "pera-rocha": ["frut", "^peras?-rocha", "polpa|" + BIO], limao: ["frut", "^lima(o|oes)-", "sumo"], "cogumelos-laminados": ["^(?!.*(conserv|enlatad)).*(veget|legum|cogumel)", "^cogumelos?-.*lamin", "conserva|lata|cong"],
  "couve-branca": ["veget|legum|couve", "^couve-(branca|coracao|repolho)|^repolho", "cong"], "couve-lombarda": ["veget|legum|couve", "^couve-lombard", "cong"], "feijao-verde": ["veget|legum", "^feijao-verde", "cong|cortado|frip|cozid|fino|" + BIO],
  "milho-cozido": ["veget|legum", "^(milho-.*(cozid|espiga|macaroca)|macaroca)", "pipoca|doce-lata"], "cebola-congelada": ["congel", "^cebola", "anel|aros|frit"], "feijao-verde-congelado": ["congel", "^feijao-verde", ""],
  "abobora-manteiga": ["veget|legum", "^abobora-.*(manteiga|butternut)|^abobora-mant", "cong"], curgete: ["veget|legum", "^(curgetes?|courgettes?)", "cong|esparg"],
  // Talho e peixaria
  "peito-frango": ["talho|carne|aves|frango", "^(peitos?-(de-)?frango|frango-peito)", "panad|fiambre|fumad|fatiad|recheado|tempera|cong"], "bifes-de-frango": ["talho|carne|aves|frango", "^(bifes?-(de-)?(peito-)?(de-)?frango|frango-bifes?)", "panad|cong"],
  "bifes-peru": ["talho|carne|aves|peru", "^(bifes?-(de-)?(peito-)?(de-)?peru|peru-bifes?)", "panad|cong"], "perninhas-de-frango": ["talho|carne|aves|frango", "(pernas?|perninhas?|coxas?).*frango|frango.*(perna|perninha|coxa)", "cong|tempera|panad"],
  "carne-picada": ["talho|carne|bovino|suino", "^(carne-)?picad", "hamb|vegeta|cong", { Mista: "mist", Porco: "porco|suin", Peru: "peru", Novilho: "novilh|bovin|vaca|vitel|minhota" }],
  salmao: ["peix", "^((lombos?|postas?|tranches?|filetes?|medalhoes)-(de-)?)?salmao", "fumad|empad|hamb|burger|cabeca|aparas", { Congelado: "cong|iglo|pescanova", Fresco: "" }], pescada: ["peix", "pescada", "^cabeca|^caras|^rabos|panad|empad|filete-de|douradinh|barrinhas", { Congelada: "cong|n-?[1-5]|medalh", Fresca: "" }],
  bacalhau: ["peix|bacalhau", "^(bacalhau|lombos?-(de-)?bacalhau|postas?-(de-)?bacalhau)", "natas|bras|pastel|desfiad|past|cabeca|caras|lingua|migas|aparas|fresco", { "Demolhado congelado": "demolh|cong", Seco: "" }],
  fiambre: ["fiambre|charcut", "^fiambre", "peru|cubos|pate|barrar|diablitos|pizza", { Frango: "frango", Pá: "fiambre-da-pa\\b", Corrente: "corrente", "Perna extra": "perna" }],
  "fiambre-de-peru": ["fiambre|charcut", "fiambre.*peru|peito-(de-)?peru", "frango|pate|cubos"], bacon: ["bacon|charcut", "^bacon", "vegeta|snack"], "salmao-fumado": ["fumad|peix|charcut", "^salmao-.*fumad", "pate"],
  "vitelao-para-estufar": ["talho|carne|bovino", "(vitel|novilh|bovin).*(estuf|guis|cozer)|(estuf|guis|cozer).*(vitel|novilh|bovin)", "cong"], "vitelao-pa-e-acem": ["talho|carne|bovino", "(^|-)(acem|pa-(e|de))-?.*(vitel|novilh|bovin)|(vitel|novilh|bovin).*-acem", "cong|hamb|picad|almond"],
  "tiras-de-entrecosto": ["talho|carne|suino|porco", "entrecosto|piano", "bbq|barbecue|forno|slow|cozinh"], "entrecosto-cozinhado-lento": ["", "entrecosto.*(bbq|barbecue|slow|cozinhad|forno)|(bbq|slow).*entrecosto", "molho|batata|snack|tempero|aperitivo"],
  "bife-da-vazia": ["talho|carne|bovino", "vazia", "cong|hamb"], "salsicha-fresca": ["talho|carne|suino|porco|enchid", "^salsichas?-.*fresc", "soja"], "lombo-de-porco": ["talho|carne|suino|porco", "^lombo-(de-)?porco|^porco-lombo", "fumad|assad|recheado|fatiad"],
  "paloco-desfiado-congelado": ["peix|cong", "paloco|escamudo", ""], douradinhos: ["congel", "^(douradinhos|crocantes?-(de-)?peix|barrinhas-(de-)?p)", "vegeta"],
  // Congelados
  "ervilhas-congeladas": ["congel", "^ervilhas", "cenoura|mistura|" + BIO], "brocolos-congelados": ["congel", "^broc[ou]l", "couve|mistura"], "espinafres-congelados": ["congel", "^espinafres", "creme|natas"],
  "couve-flor-congelada": ["congel", "^couve-flor", "brocul|mistura|gratin"], "legumes-congelados": ["congel", "^(mistura.*legum|salteado|juliana|macedonia|mix-.*legum|legumes)", "quinoa|camarao|gambas|frango|" + BIO], "cogumelos-congelados": ["congel", "^cogumelos", ""],
  "batatas-pre-fritas": ["congel|batata", "^batatas?-.*(pre-frit|noisette)", "batatas?-doce|snack"], "frutos-vermelhos-congelados": ["congel", "^(frutos-(vermelh|silvest)|mix-.*(vermelh|silvest)|framboesas?-cong|mirtilos?-cong)", "cobert|gelado|banana|acai|manga"],
  "camarao-congelado": ["congel", "^(camarao|miolo-(de-)?camarao)", "panad|alho|rissol|gambas"], "lulas-congeladas": ["congel|lula", "^(lulas?|tubos-.*lula|argolas-.*lula)", "rechead|panad|roman|caldeirad|fresc|tiras"],
  "nuggets-de-frango": ["congel", "^nuggets", "vegeta|vegan|soja"], "hamburgueres-congelados": ["congel", "^hamb", "vegeta|vegan|lentil|grao|feijao|salmao|soja|gluten", { Frango: "frango|aves", Vaca: "" }], "rissois-congelados": ["congel", "^(mini-)?(rissois|croquetes)", "vegeta"],
  "lasanha-congelada": ["congel", "^lasanha-.*(bolonh|carne)", "gluten"], gelados: ["gelad", "^gelados?-", "cone|sandwich|mini|barra|bombom|bombon|pau|majestic|magnum|calippo|multipack|snickers|mars|twix|pastilha|gelatina|maquina"],
  // Laticínios e ovos
  leite: ["leite", "^leite-", "lactose|achoc|chocol|proteic|calcio|cond|coco|evap|infantil|crescim|omega|po-|cabra|kefir|morango|baunilh|aveia|cola|" + BIO, { "Meio-Gordo": "meio-gordo|m-g", Magro: "magro", Gordo: "gordo|inteiro" }],
  ovos: ["ovos|biologic", "^ovos?-", "codorniz|chocolate|pascoa|clara|cozid|liquid", { "M/L": "(classe|cl)-m-?(e-)?l\\b", XL: "xl", L: "(classe|cl|solo|premium)-l\\b", M: "(classe|cl|solo)-m\\b" }],
  "queijo-fatiado": ["queijo", "queijo.*fatia|fatias", "ralad|cabra|vegan|fundid|snack", { Light: "light|magro|leve|-50|50-(gordura|mg)|menos-50", Flamengo: "flameng|limiano|casteloes|terra-nostra", Gouda: "gouda", Emmental: "emm?ent[ah]l", Mozzarella: "mozz?arell?a", Cheddar: "cheddar", Edam: "edam" }], manteiga: ["manteiga", "^manteiga-", "magra|light|amend|cacau|vegeta|alho|lactose", { "Sem sal": "sem-sal|s-sal", "Com sal": "" }],
  iogurtes: ["iogurt", "^iogurtes?-", "liquid|proteic|bifid|soja|infant|skyr|lactose|kefir|vegeta|beber", { Grego: "greg", Natural: "natura", Pedaços: "pedac", Aromas: "aroma|morango|banana|baunilh|pessego|coco|limao|frut" }],
  "natas-light": ["nata|bechamel|culin|leite|manteig", "^natas?-.*(light|leve|magr|ligeir)", "pastel|vegeta|soja"], natas: ["nata|bechamel|culin|leite|manteig", "^natas?-", "light|leve|magr|ligeir|pastel|vegeta|soja|acid|lactose"],
  "iogurte-proteico-morango": ["iogurt|protei", "^iogurte.*(protei.*morang|morang.*prote)", "liquid|beber|pudim|leite|barra"], "iogurte-skyr-natural": ["iogurt|protei", "skyr.*natur", "liquid|beber"], "iogurte-liquido-magro": ["iogurt", "^iogurte.*(liquid.*magr|magr.*liquid)", "protei|soja|infant"],
  "queijo-mozzarella-ralado": ["queijo", "(mozz?arell?a.*ralad|ralad.*mozz?arell?a)", "vegan|mistura|4-queij"], "queijo-flamengo-ralado": ["queijo", "(flameng.*ralad|ralad.*flameng)", "vegan"], "manteiga-magra": ["manteiga|barrar", "manteiga-.*(magra|light|leve)", "amend"],
  "queijo-fresco": ["queijo", "^queijos?-.*fresco", "ralad|barrar|creme|cottage|quark|vegan|cabra|lactose|mozz?arell?a|feta|burrata|batid"], "queijo-brie": ["queijo", "(^|-)(brie|camembert)(-|$)", "vegan|panad|pizza|bolach", { Camembert: "camembert", Brie: "brie" }], "queijo-feta": ["queijo", "(^|-)feta(-|$)", "vegan|salada|pizza|dip"],
  "queijo-parmesao": ["queijo", "(parmes|parmigiano|grana-padano)", "vegan|molho|snack|pizza", { Ralado: "ralad", "Em pedaço": "" }], "queijo-fundido": ["queijo", "queijo.*(fundid|porcoes|triang)|(^|-)vaca-que-ri", "vegan|gluten|palitos|dip"], "queijo-flamengo-inteiro": ["queijo", "^queijo-.*flameng", "fatia|ralad|vegan|lactose|light|magro|snack|cubos"],
  "queijo-curado": ["queijo", "^queijo-.*(curad|amanteigad)", "ralad|fatia|vegan|snack|fresco", { Amanteigado: "amanteigad", Cabra: "cabra", Mistura: "mistura|vaca.*ovelha", Ovelha: "ovelha", Vaca: "vaca" }],
  "queijo-mozzarella-fresca": ["queijo", "mozz?arell?a", "ralad|fatia|pizza|vegan|trufa|lactose|light|palitos|snack|panad|salada|sticks|barra|cheddar|infusao"],
  "queijo-cabra": ["queijo", "^queijo-.*(cabra|chevre)(-|$)", "curad|cura-|-cura(-|$)|vaca|ovelha|mistura|fatia|ralad|vegan|salada|ervas|figo|lactose|light|amanteigad", { Fresco: "fresco|atabafad", Rolo: "rolo|chevre" }],
  "queijo-ilha": ["queijo", "^queijo-.*(sao-jorge|s-jorge|ilha-(de-)?sao-miguel)", "ralad|fatia|vegan|snack", { "São Jorge": "s(ao)?-jorge", "São Miguel": "miguel" }],
  "queijo-serra": ["queijo", "^queijo-.*(serra-(da-)?estrela|azeitao)", "ralad|fatia|vegan|velho|barrar|creme", { "Serra da Estrela": "estrela", "Azeitão": "azeitao" }],
  "queijo-azul": ["queijo", "^queijo-.*(azul|roquefort|gorgonzola)", "vegan|lactose|molho|creme|barrar|ralad|pizza|gouda|vaca-que-ri|porcoes|ilha|trufa", { Roquefort: "roquefort", Gorgonzola: "gorgonzola", Azul: "azul" }],
  "queijo-mascarpone": ["queijo", "mascarpone", "molho|pizza|gelado|gorgonzola"], "queijo-ricotta": ["queijo", "^queijo-.*ricott?a", "espinafre|molho|vegan"],
  "queijo-mini": ["queijo", "babybel", "vegan|mix", { Light: "light", Normal: "" }],
  "queijo-pedaco": ["queijo", "^queijo-.*(gouda|emm?ent[ah]l|cheddar|edam)", "fatia|ralad|vegan|lactose|light|cabra|noz|cominhos|cebola|trufa|ovelha|snack|palitos|fundid|creme|barrar|cubos|triang|porcoes|pizza|molho|pesto|mediterr|azul|mozz", { Gouda: "gouda", Emmental: "emm?ent[ah]l", Cheddar: "cheddar", Edam: "edam" }],
  "queijo-ralado": ["queijo", "^queijo-.*ralad", "mozz?arell?a|flameng|parm|grana|vegan|lactose|light|pecorino", { "Da ilha": "ilha|sao-jorge", "Vários queijos": "[2345]-queij|mistura|pizza|quatro|tres-queij", Emmental: "emm?ent[ah]l" }],
  "queijo-cottage": ["queijo", "cottage", ""], "queijo-para-grelhar": ["queijo", "queijo.*(grelhar|halloumi)", ""], "queijo-creme": ["queijo", "(queijo-)?(creme|barrar|philadelphia)", "ervas|alho|chocol|vegan|salm|triang"], "queijo-creme-de-ervas": ["queijo", "(creme|barrar|boursin|philadelphia).*(ervas|alho)|boursin", "vegan"],
  "quark-de-framboesa": ["iogurt|queijo|protei|sobrem", "quark.*framb", ""], "quark-de-baunilha": ["iogurt|queijo|protei|sobrem", "quark.*baun", ""], "bebida-de-aveia-e-chocolate": ["bebida|veget", "aveia.*(choco|cacau)", "bolach|barra|granola"],
  // Padaria
  "pao-forma": ["pao|padaria|tosta", "^pao-(de-)?forma", "codea|crosta|brioche|gluten|cereais|sementes|centeio", { Integral: "integr", Trigo: "" }], "pao-mistura": ["pao|padaria", "^pao-.*mistura", ""], tostas: ["tosta", "^tostas?-", "mini|alho|gluten|recheio|cereais|centeio|milho|arroz", { Integrais: "integr", Trigo: "" }],
  bolachas: ["bolach", "^bolachas?-", "cobert|choco|infantil|bebe|gluten|recheio", { Maria: "maria", "Água e sal": "agua-e-sal|agua-sal", Torrada: "torrad|tostad" }], "tortilhas-wrap": ["", "^(tortilhas?-.*(wrap|trigo)|wraps?-)", "chips|snack|milho|frango|salada"],
  "bolachas-wafer-baunilha": ["bolach", "waff?ers?.*baunilh", "gluten|(sem|s|0)-acucar|rolinho"], "bolachas-mini-cacau": ["bolach", "mini.*(cacau|choco)", "bebe|tartele"], "pao-de-forma-sem-codea": ["pao|padaria", "pao.*(sem-(codea|crosta)|s-codea)", "gluten"], "pao-de-mafra": ["pao|padaria", "^pao-.*mafra", ""],
  "argolas-de-chocolate-branco": ["bolach|chocol|bolo", "argolas?.*branc", ""], "pao-de-alho-congelado": ["congel|pao|padaria", "(pao|baguete)-.*alho", "tosta|crouton|ralado|queijo"], "pao-de-forma-brioche": ["pao|padaria|tosta", "pao.*brioche|brioche.*(fatia|forma)", "hamb|mini|pepitas|recheado|hot|preparado|gluten"], madalenas: ["bol|padaria|pastel", "^madalenas?", "recheada|gluten"], "bolachas-sabor-belga": ["bolach", "^bolach.*(belga|speculoos|lotus)", "creme|gelado|cobert"],
  // Mercearia
  "arroz-agulha": ["arroz", "arroz-.*agulha", "integr|cozid|" + BIO], "arroz-basmati": ["arroz", "arroz-.*basmati", "integr|cozid|refeic|minut|" + BIO], "arroz-integral": ["arroz", "arroz-.*integr", "cozid|tortit|minut|" + BIO],
  massa: ["massa", "", "integr|gluten|fresca|recheada|" + BIO + "|lasanh|noodle|molho|ovo|instant", { Esparguete: "esparguete|spaghet", "Fusilli tricolor": "(fusil|espiral|espirais).*tricol|tricol.*(fusil|espira)", "Laços tricolor": "(lacos|lacinhos|farfalle).*tricol|tricol.*(lac|farf)", Fusilli: "fusil|espiral|espirais", Laços: "lacos|lacinhos|farfalle", Penne: "penn[eo]|penas", Conchas: "conch|buzio", Cotovelos: "cotovel", Macarrão: "macarr" }],
  "massa-espirais-integral": ["massa|integr", "(espira|fusil).*integr|integr.*(espira|fusil)", "gluten"], cuscuz: ["", "^(cuscuz|cuscus|cous-?cous|massa-cusc)", "cuscuzeira|salada|refeic|preparad|" + BIO], "azeite-virgem-extra": ["azeite", "azeite-.*virgem-extra|azeite-.*extra-virgem", BIO + "|spray|trufa|aromat"], oleo: ["mercearia|azeite", "^oleo-", "coco|sesam|" + BIO + "|amend|linha|azeitona"],
  farinha: ["farinha", "farinha-.*(trigo|tipo|fina|branca|fermento)", "integr|milho|centeio|" + BIO + "|gluten|amido|mandioca|espelta|aveia|arroz|grao|amendoa|coco|hero|lactea|preparado|pizza", { "Com fermento": "com-fermento|c-fermento", "Sem fermento": "" }], acucar: ["acucar", "^acucar-", "mascav|amarelo|baunilh|po-|em-po|coco|" + BIO + "|cana|saquet|cubos|stick|stevia|demerara|moreno|gelificante"],
  sal: ["sal-|sal/|temper", "^sal-", "rosa|himal|ervas|alho|maquina|flor|limao|picante|loica", { Fino: "fino|mesa|refinad", Grosso: "gross" }], atum: ["atum", "^atum-", "salada|pate|fresco|pasta|bife|gato|tomate|picante|molho|ovas", { "Ao natural": "natural|agua", Água: "agua", Azeite: "azeite", Óleo: "oleo|vegetal|girassol" }],
  "tomate-conserva": ["conserv|polpa|tomate", "tomate", "ketchup|cebola|manjer|basil|cherry|seco|molho|pesto|sopa", { Pelado: "pelad", Triturado: "tritur|picad|pedac|cubos", Polpa: "polpa|concentr|passata" }], "polpa-de-tomate-com-cebola-e-alho": ["conserv|polpa|tomate|molho", "tomate.*(cebola|alho)", "sopa|manjer"],
  "cereais-aveia": ["cerea|floco", "", "barra|gluten|bebe", { "Flocos de aveia": "flocos.*aveia|aveia.*flocos", Cereais: "corn-flakes|flocos-(de-)?milho" }], "cereais-de-chocolate": ["cereais-(infantis|crianca)", "choc|nesquik", "barra|granola|muesli|branco|" + BIO], "barras-de-cereais": ["barra", "^barras?-.*cereais", "protei|gluten|bebe"],
  cafe: ["cafe", "^cafe-", "capsula|descaf|pastilha|bebida|latte|frio|cappuc|mocha|galao", { Solúvel: "soluv|liofiliz", Grão: "grao", Moído: "moid" }], "achocolatado-em-po": ["achocolatados", "achocolatad|nesquik|cola-cao|colacao|suchard|em-po", "liquid|pronto|barra|gelad|garrafa|200ml|capsula|cafe|tablete|culinaria|quente"], "cappuccino-em-saquetas": ["cafe|capp|soluv", "cappuc", "capsula|frio|latte|dolce|copo|bebida|\\d-?ml"], "chicoria-soluvel": ["cafe|cereais|bebidas|cevada", "chicoria", "capsula"],
  "pastilhas-elasticas-de-menta": ["pastilh", "^pastilhas.*(menta|spearmint|hortela|mint)", "rebucado|gelado"], "pizza-de-fiambre-e-queijo": ["pizz", "^pizzas?-.*(fiambre|prosciutto)", "cogum|funghi|ananas|mini|calzone"], "pizza-de-atum-e-bacon": ["pizz", "atum", "mini"], "pota-em-caldeirada": ["conserv", "(pota|lulas?).*cald", "rechead"],
  "salsichas-em-lata": ["salsich|conserv", "^salsichas?-", "aves|peru|frango|vegeta|vegali|soja|fresc|queijo|tofu"], "salsichas-de-aves-em-lata": ["salsich|conserv", "salsichas?-.*(aves|peru|frango)", "fresc|vegeta|queijo"], "noodles-de-galinha": ["", "noodles?.*(galinh|frango|chicken)", "gato|cao"], "milho-em-lata": ["conserv", "^milho", "pipoca|baby|cong"],
  mel: ["mel-|mel/|compot|doce", "^mel-", "melancia|melao|cana|mostarda"], tomilho: ["temper|erva|especi", "^tomilho", "vaso|fresco"], "caju-natural": ["frut|snack|aperit|sec", "^caju", "sal|torrad|tostad|frit|picant|mel|mistura|manteiga|barra"], "caju-com-sal": ["frut|snack|aperit|sec", "caju.*(sal|torrad|frit)", "sem-sal|manteiga|mel-|barra|picant"], "ameixa-seca": ["frut|sec", "ameixas?-.*(sec|caroco|pasta)", "sumo|iogurt"], "tapioca-hidratada": ["", "tapioca.*hidrat|goma.*tapioca", "chips|snack"],
  "gelatina-light": ["gelat|sobrem", "gelatina.*(light|-0%?-|zero|sem-acucar)", "pronta|copo|folha|\\dx1\\d\\d|pack"], "tamaras-sem-caroco": ["frut|sec", "tamaras?.*(s-|sem-)?carococ?|tamaras?-", "barra|recheada|com-caroc|c-caroc|" + BIO], ketchup: ["ketchup|molho", "^ketchup|molho-ketchup", "maionese|zero|" + BIO], "pimentao-doce": ["temper|pimenta|sal-|caril", "pimenta-?o-doce|colorau|paprika-doce|pimentao-.*doce", "picante|tempero"], "alho-moido": ["temper|sal-|alho", "alho-.*(po|moid|granul)", "sal-|salsa|pao"],
   "tempero-de-cebola-e-alho": ["temper|sal-|alho", "(cebola.*alho|alho.*cebola)", "refogado|polpa|molho|sopa|maionese|tomate|murraceira|suculento"], "tempero-de-alho-e-pimentao": ["temper|sal-|alho", "(alho.*piment|piment.*alho)", "molho|entrecosto"], maionese: ["maionese|molho", "^maionese", "ketchup|alho|trufa|vegan|picante|cebola|manjer"], "drageias-de-chocolate": ["chocol|bombo|guloseim|snack", "drageias?.*choc|smarties|m&m|^m-ms", "gelado|bolach|cereais"],
  // Bebidas
  "agua-lisa": ["agua", "^agua", "com-gas|c-gas|gaseif|gasoc|pedras|frize|tonica|coco|sabor|limao|frut|micelar|aroma|destil|oxigen|ferro|toucador|colonia"], "agua-com-gas": ["agua", "agua.*(com-gas|c-gas|gaseif|gasoc)|pedras|frize-natural", "limao|sabor|frut|morango|maca|tangerin|lima|framb|groselha"], "agua-com-gas-de-frutos": ["agua", "^(agua|bebida)-.*(gas|pedras|frize).*(frut|limao|morango|tangerin|framb|groselha|manga|vermelh)", "natural|refriger"],
  sumos: ["sumo|nectar|refrig", "", "gas|ice-tea|tisana|iced|coco|smoothie|po-|refrigerante|" + BIO, { Laranja: "laranja", Maçã: "maca", Multifrutos: "multifru|tutti|8-frut|12-frut", Pêssego: "pessego", Manga: "manga", Ananás: "ananas", Pera: "-pera", Maracujá: "maracuja", Tropical: "tropica", "Frutos vermelhos": "(frutos|frutas)-vermelh" }], "vinho-em-pacote": ["vinho", "(tetra|pacote|bag-in|cartao|(^|-)1l)", "gelado|espumante"], "nectar-de-8-frutos": ["nectar|sumo", "(8|multi|12|7)-?frut|um-bongo", "gas"], "cola-zero": ["refrig", "cola.*zero|pepsi.*(zero|max)", "cafeina|cereja|limao|lima|baunilh|chocol"],
  // Limpeza
  "detergente-roupa": ["roupa|deterg", "(roupa|detergente)", "loica|amaciad|delicad|la-|manual|tira|reforc|branquead|intensific|limpa|chao|solo|perfum|anti|desinf", { Cápsulas: "caps|pods|doses-|discs|tabs", Pó: "-po-|em-po", Líquido: "liq|gel" }], amaciador: ["roupa|amaciad", "amaciador", "cabelo|toalhit"], "perfumador-de-roupa": ["roupa|amaciad", "(perfumador|perolas|intensificador)", "detergente|amaciador|agua|engomar"],
  "detergente-loica": ["loica", "loica.*manual|manual.*loica|lava-loica|^detergente-loica", "maquina|sal-|abrilh|pastilh|limpa|esfreg|aditiv"], "detergente-maquina-loica": ["loica|maquina", "loica.*maquina|maquina.*loica", "manual|sal-|abrilh|limpa|aditiv|cuida|roupa|odor|desod|calcario", { Gel: "gel", Pastilhas: "past|caps|tabs|quantum|platinum|all-in|tudo|ultimate|\\dp\\b|proexpert|sun-ultra", Pó: "(^|-)po(-|$)" }],
  "papel-higienico": ["papel|higien", "papel-higienico", "humid|toalhit"], "papel-higienico-humido": ["papel|higien|toalhit", "(papel-higienico.*humid|toalhitas?.*(wc|higienic))", "bebe"], "papel-cozinha": ["cozinha|papel|rolo", "(rolo|papel)s?-(de-)?cozinha", "vegetal|aluminio|suporte"], "sacos-lixo": ["saco|lixo|limpeza|casa", "sacos?-.*lixo", "cao|dejet", Object.fromEntries([5, 10, 20, 30, 50, 100, 120].map((n) => [`${n}L`, `(^|\\D)${n}-?l(?![a-z])`]))],
  "gel-sanitario-com-lixivia": ["wc|casa-de-banho|limpeza|lixiv", "(gel|wc|sanit).*lixiv|lixiv.*(gel|wc)", "roupa|toalhit"], "bloco-sanitario": ["wc|casa-de-banho|limpeza", "bloco", "cera|recarga-ambi"], "percarbonato-de-sodio": ["", "percarb", ""], "limpa-tudo-em-spray": ["limpeza|multiu", "(multiusos|limpa-tudo|multi-?superf).*(spray|pistola)|spray.*multi", "madeira|vidro|recarga|nodoa|textil|vanish"],
  // Higiene
  "gel-banho": ["banho|sabonete|corpo", "gel-(de-)?(banho|duche)", "bebe|crianca|infant|pack|coffret"], champo: ["champo", "champo", "caspa|seco|bebe|crianca|cao|gato|kids|infant|solido"], "champo-anticaspa": ["champo", "champo.*caspa|caspa.*champo|head", "2em1-pack"], "pasta-dentes": ["dent|oral", "(pastas?-|dentifric)", "bebe|crianca|kids|junior|escova|protese|corega"],
  desodorizante: ["desodor", "", "ambient|calcado|wc|pes", { "Roll-on": "roll", Spray: "spray|aero|vapor|deo-sp", Stick: "stick", Creme: "creme" }], toalhitas: ["toalhit|fralda|bebe", "toalhitas?", "desmaq|wc|higienic|chao|limpeza|oculos|intim|resguard"], fraldas: ["fralda|bebe", "fraldas?", "cueca|pants|toalhit|incont|banho|adult|praia|noite", Object.fromEntries([1, 2, 3, 4, 5, 6, 7].map((n) => [`T${n}`, `(t|tamanho-|tam-|nature-)${n}(?!\\d)`]))],
  "agua-micelar": ["rosto|corpo|face|limpeza|desmaq|creme", "micelar", "toalhit|pack|gel"], "sabonete-liquido": ["sabonete|banho|maos", "sabonete-liquido|sabao-liquido", "intim|bebe|roupa"], cotonetes: ["algod|cotonet|higien|saude|primeir", "cotonet", ""], compressas: ["saude|primeir|algod|penso", "^compressas?-", "gel|frio"], "alcool-96": ["saude|primeir|limpeza", "alcool.*96", "gel|sem-alcool|toalhit|vinho|cerveja"],
  "gel-intimo": ["intim|higien", "(gel|emulsao|solucao|higiene).*intim|intim.*gel", "toalhit|lubrif|creme"], "laminas-descartaveis": ["barb|depil|lamin", "(laminas?|maquinas?).*descart", "recarga|creme|espuma|eletric|cera"], "pensos-higienicos": ["penso|feminina|higien", "^pensos?-.*higienic", "diari|incont|reutiliz|tampo"],
};

const semAcentos = (t) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
/** Endereço → "corredor/…" e "nome-do-artigo", sem acentos. */
export function partirEndereco(url) {
  // "40%2F60" faz parte do nome ("miolo-de-camarao-40/60"): não separa pastas.
  const p = semAcentos(decodeURIComponent(new URL(url).pathname.replace(/%2F/gi, "-"))).replace(/\.html$/, "").split("/").filter(Boolean);
  if (/^\d+$/.test(p.at(-1))) p.pop(); // no Auchan o número vem à parte
  return { nome: p.pop()?.replace(/-\d{4,}$/, "") ?? "", corredor: p.join("/") + "/" };
}
const compiladas = Object.entries(REGRAS).map(([id, [corredor, sim, nao, variantes]]) => ({ id, corredor: new RegExp(corredor), sim: new RegExp(sim), nao: nao ? new RegExp(nao) : null,
  variantes: variantes ? Object.entries(variantes).map(([v, r]) => [v, new RegExp(r)]) : null }));
const FORA = /^(pt\/)?(animalia|garrafeira)\b|animais|bebe-e-crianca\/alimentacao|alimentacao-infantil/;

/** Produtos do catálogo a que este artigo pode corresponder: [{ produto_id, variante }]. */
export function reconhecer(url) {
  const { nome, corredor } = partirEndereco(url);
  if (/^https:\/\/www\.continente\.pt\//.test(url)) return aplicar(nome, null); // o endereço não diz o corredor
  // Secções sem corredor (a marca da loja, as promoções): vai só pelo nome.
  return FORA.test(corredor) ? [] : aplicar(nome, /(as-nossas-marcas|promocoes)\//.test(corredor) ? null : corredor);
}
/** O mesmo só pelo nome, sem saber o corredor (texto copiado de uma página). A pessoa confirma sempre. */
export const reconhecerNome = (nome) => aplicar(semAcentos(nome).replace(/[^a-z0-9%&']+/g, "-").replace(/^-|-$/g, ""), null);

function aplicar(nome, corredor) {
  // Só pelo nome: comida para animais não é comida, e "sandes de queijo" ou "snack com queijo" não são queijo.
  if (corredor == null && /(^|-)(gatos?|cao|caes|racao)(-|$)/.test(nome) && !/linguas?-de-gato/.test(nome)) return [];
  const levaQueijo = corredor == null && /-(com|de|e|a|ao|sabor)-(creme-de-)?queijo/.test(nome) && !/^(fatias|cubos|barra|bola|creme|palitos)-/.test(nome);
  return compiladas.flatMap((r) => {
    if (levaQueijo && r.id.startsWith("queijo")) return [];
    // Sem corredor, o nome tem de dizer o que é: "cereais" ou uma palavra do corredor.
    if (!(corredor == null ? nome.includes(r.id.split("-")[0].replace(/s$/, "").slice(0, 5)) || (r.corredor.source !== "(?:)" && r.corredor.test(nome)) : r.corredor.test(corredor)) || !r.sim.test(nome) || r.nao?.test(nome)) return [];
    if (!r.variantes) return [{ produto_id: r.id, variante: null }];
    // Os ovos "M/L" trazem dos dois tamanhos: servem a quem pede M e a quem pede L.
    if (r.id === "ovos" && /(classe|cl)-m-?(e-)?l\b/.test(nome)) return ["M/L", "M", "L"].map((variante) => ({ produto_id: r.id, variante }));
    const v = r.variantes.find(([, x]) => x.test(nome));
    if (!v) return [];
    // Atum "ao natural" e "em água" é o mesmo produto.
    const iguais = r.id === "atum" && v[0] === "Ao natural" ? ["Ao natural", "Água"] : [v[0]];
    return iguais.map((variante) => ({ produto_id: r.id, variante }));
  });
}
