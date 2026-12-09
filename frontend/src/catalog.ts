type CatalogSection = { slug: string; label: string; products?: CatalogProduct[] };

type CatalogProduct = { name: string; reference: string; image: string };

export const catalogSections: Record<string, CatalogSection[]> = {
  "climatizacion": [
    { slug: "accesorios-radiadores", label: "Accesorios para radiadores",
      products: [
        {
          name: "Tapones y reductores para radiadores",
          reference: "tapones-radiadores",
          image: "taponesradiador.jpg",
        },
      ],
    },
    { slug: "accesorios-caldera-gas", label: "Accesorios para calderas de gas",
      products: [
        {
          name: "Piezas de la caldera que se han cambiado y accesorios",
          reference: "piezas-caldera",
          image: "41t42X6u+nL._AC_SX679_.jpg",
        },
      ],
    },
  ],
  "fontaneria": [
    { slug: "wc-mecanismos-cisterna", label: "Mecanismos de cisterna",
      products: [
        {
          name: "Botones pulsadores para sistemas de descarga de cisterma de WC",
          reference: "botones-pulsadores-cisterna",
          image: "boton.jpeg",
        },
        {
          name: "mecanismos descargadores completos o partes del descargador de cisterna de WC",
          reference: "descargadores-completos",
          image: "descargador.webp",
        },
        {
          name: "Accesorios pequeños sueltos asociados al mecanismo de descarga: arandelas, tuercas especiales, tornillos de agarre al inodoro, etc.",
          reference: "accesorios-descargadores",
          image: "41w3-5+sjaL._SX522_.jpg",
        },
        {
          name: "Trozos de descargadores: boya, trozos del mecanismo, etc",
          reference: "descargadores-trozos",
          image: "411VmAfG1CL._AC_SX679_.jpg",
        },
        {
          name: "Accesorios grandes sueltos asociados al mecanismo de descarga: arandela de plastico grande de debajo, goma negra, herramienta para collar arandela, etc",
          reference: "acc-descargadores-grandes",
          image: "386873-LEGRAND-1000.jpg",
        },
      ],
    },
    { slug: "sifones-desague", label: "Sifones y accesorios de desagüe",
      products: [
        {
          name: "Sifones tipo botella",
          reference: "sifon-botella",
          image: "sifon-botella-jimtem-s-69-1-1-2.jpg",
        },
        {
          name: "Sifones tipo curvo",
          reference: "sifon-curvo",
          image: "media.webp",
        },
        {
          name: "Enlace tubos lisos. Blanco y gris",
          reference: "enlace-tubos-lisos",
          image: "enlace-tubos-lisos.webp",
        },
        {
          name: "Tubos alargadores para sifones. Todos los colores y acabados",
          reference: "tubo-alargador",
          image: "tubo-alargador.webp",
        },
        {
          name: "Tuercas enlace pvc",
          reference: "tuercas-pvc",
          image: "tuerca-pvc-roscar-hembra_2.jpg",
        },
        {
          name: "Manguitos para desagüe inodoro, wc, cocina, etc.. Pvc. Con rosca. Todos los colores",
          reference: "manguitos-pvc-rosca",
          image: "enlaceconrosca.webp",
        },
        {
          name: "Enlace doble para desague lavadora",
          reference: "enlace-doble-lavadora",
          image: "enlace-doble-lavadora.webp",
        },
        {
          name: "Enlace simple codo o formas distintas para desague lavadora y derivados",
          reference: "enlace-simple-codo",
          image: "enlace-simple-codo.webp",
        },
      ],
    },
    { slug: "sumideros", label: "Sumideros",
      products: [
        {
          name: "Sumidores de tipo sifonico",
          reference: "sumideros-sifonicos",
          image: "sumiderosifonico.webp",
        },
      ],
    },
    { slug: "valvulas-desague", label: "Válvulas de desagüe",
      products: [
        {
          name: "Valvulas tipo click",
          reference: "valvulas-click",
          image: "valvulaclick.webp",
        },
        {
          name: "Restos valvulas desague y desagues",
          reference: "restos-desagues",
          image: "valvula-desague-para-fregaderos.jpg",
        },
      ],
    },
    { slug: "latiguillos", label: "Latiguillos y ducha",
      products: [
        {
          name: "Latiguillo de fontanería flexible de agua para cisterna wc, grifo lavabo o fregadero de cocina o baño. Acero inoxidable.",
          reference: "latiguillos-acero-inoxidable",
          image: "tubflexible.png",
        },
        {
          name: "Flexos para ducha y sus accesorios",
          reference: "flexos-ducha",
          image: "flexos-ducha.jpeg",
        },
        {
          name: "Alcachofas para la ducha",
          reference: "alcachofas-ducha",
          image: "alcachofas-ducha.jpeg",
        },
        {
          name: "Latiguillos para la lavadora",
          reference: "latiguillos-lavadora",
          image: "61VBijb5ZOL._AC_SX679_.jpg",
        },
        {
          name: "Tubos de desague flexibles",
          reference: "tubos-desague-flexible",
          image: "8435574219558_1.jpg",
        },
        {
          name: "Soporte de plastico para colgar tubo flexible de desague",
          reference: "soporte-curvo-tubo",
          image: "41+tE44VEYL._AC_SX679_.jpg",
        },
      ],
    },
    { slug: "juntas", label: "Juntas cónicas",
      products: [
        {
          name: "juntas y gomas union juntas de estanqueidad para grifos y tuberias",
          reference: "juntas-varias",
          image: "juntawc.jpg",
        },
      ],
    },
    { slug: "griferia-paso", label: "Grifería de paso",
      products: [
        {
          name: "Valvula o llave de paso de agua tipo palanca",
          reference: "valvula-palanca",
          image: "3021 06.jpeg",
        },
        {
          name: "Valvula de palomilla",
          reference: "valvula-palomilla",
          image: "valvulapalomilla.jpeg",
        },
        {
          name: "Llave de paso de agua de mariposa",
          reference: "llave-mariposa",
          image: "valvula-mariposa-Arco.png",
        },
        {
          name: "Llave de paso de agua de globo o de asiento plano",
          reference: "llave-globo",
          image: "valvulamanualdeglobo.webp",
        },
        {
          name: "Llave de paso de agua o válvula de cuña o compuerta",
          reference: "llave-compuerta",
          image: "valvula-de-copuerta.png",
        },
        {
          name: "Llave de paso de agua de bola o de cono giratorio",
          reference: "llave-bola",
          image: "valvula-de-bola.png",
        },
        {
          name: "Llave de paso de agua de diafragma",
          reference: "llave-diafragma",
          image: "Válvula-Diafragma-sigaltec.jpg",
        },
        {
          name: "Las llaves de corte de escuadra",
          reference: "llave-escuadra",
          image: "valvula-de-escuadra-arco.png",
        },
        {
          name: "embellecedores y piezas montaje llave de empotrar en pared",
          reference: "piezas-llave-empotrar",
          image: "embellecedor_llave_emptrar.webp",
        },
      ],
    },
    { slug: "evacuacion-agua", label: "Evacuación de agua",
      products: [
        {
          name: "Tubos pvc evacuacion flexibles",
          reference: "tubo-pvc-flexible",
          image: "tubo-pvc-flexible.jpg",
        },
        {
          name: "Manguitos dual PVC flexibles",
          reference: "manguitos-pvc-flexibles",
          image: "manguitopvc.jpeg",
        },
        {
          name: "Manga flexible y parecidos",
          reference: "manga-flexible",
          image: "mangaextensible.jpeg",
        },
        {
          name: "Tubos pvc evacuación rigidos",
          reference: "tubo-pvc-rigido",
          image: "tuboblancorigido.jpeg",
        },
        {
          name: "Manguitos para desagüe de inodoro pvc, con muescas de adaptación. Trozos. Blancos y grises",
          reference: "manguitos-pvc-desgues-rigidos",
          image: "12.webp",
        },
        {
          name: "Tapones reduccion tubos",
          reference: "tapon-reduccion-tubos",
          image: "tapon-reduccion-tubos.jpeg",
        },
        {
          name: "Mangueras flexibles drenaje, que conservan la forma. Sobretodo negras",
          reference: "mangueras-flexibles-drenaje",
          image: "S50ea219a68cb467e96d1853d9212f97d5.jpeg_640x640q75.jpeg_.avif",
        },
      ],
    },
    { slug: "accesorios-fontaneria", label: "Accesorios de fontanería",
      products: [
        {
          name: "Tapones hexagonales para fontaneria",
          reference: "tapon-hexagonal",
          image: "tapon-hexagonal.jpeg",
        },
        {
          name: "racores de laton de 3/4",
          reference: "racores-laton-34",
          image: "racor34.webp",
        },
        {
          name: "racores de laton de 3/8",
          reference: "racores-laton-38",
          image: "racor38.webp",
        },
        {
          name: "adaptador de 3/4 a 3/8 laton",
          reference: "adaptador-laton-34-38",
          image: "51cha4iNaoL._AC_SY300_SX300_QL70_ML2_.jpg",
        },
        {
          name: "codo laton 3/8",
          reference: "codo-laton-38",
          image: "codo-de-laton-roscado-90-h-h-3-4.webp",
        },
      ],
    },
  ],
  "electrodomesticos": [
    { slug: "telefons-fixes", label: "Teléfonos fijos" },
    { slug: "planxes", label: "Planchas" },
    { slug: "accesorios-congelador", label: "Accesorios para congeladores" },
    { slug: "soportes-pantalla-pared", label: "Soportes de pared para pantallas" },
    { slug: "microfonos", label: "Micrófonos" },
    { slug: "mecanismos-elect-antiguos", label: "Mecanismos electrónicos antiguos" },
  ],
  "portes-finestres": [
    { slug: "poms", label: "Poms" },
    { slug: "tiradors", label: "Tiradors" },
    { slug: "maniveles-porticons", label: "Maniveles porticons" },
    { slug: "tanques-especials", label: "Tanques especials" },
    { slug: "accessoris-porticons", label: "Accessoris porticons" },
    { slug: "accessoris-finestres-alumini", label: "Accessoris finestres d'alumini" },
    { slug: "accessoris-panys", label: "Accessoris panys" },
    { slug: "panys-electrics", label: "Panys electrics" },
  ],
};
