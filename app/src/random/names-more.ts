// First names of people, by sex: many, since a first name is what one remembers.
const list = (text: string) => text.trim().split(/\s+/);

export const FIRST_NAMES = {
  Human: {
    woman: list("Adeline Agnes Alba Amina Annika Aska Aveline Beatrix Belinda Berit Blanka Calla Carmela Cosima Dagny Dalia Delphine Dorothea Edda Elina Eloise Emmeline Esther Eulalia Fabienne Farida Faustina Flora Frida Genevra Gerda Ginevra Gudrun Gwendolyn Hanne Helena Henrike Hilda Ida Ileana Imogen Ines Ingrid Irina Isaura Ismene Jadwiga Johanna Josefa Judith Juliana Kalina Karin Katya Klara Lavinia Leonor Leila Lisbet Lorena Lucinda Ludmila Magda Malwina Margit Marisol Marta Melisande Merete Milena Minna Mona Nadia Nerea Nina Noemi Nora Ofelia Olga Oriana Ottilie Paloma Pelagia Philippa Ragna Ramona Regina Rhea Romilda Rosina Runa Ruta Salome Samira Sanna Sidonie Signe Sigrun Sofia Solveig Sunniva Sylvia Tabea Talia Tekla Teresa Tilda Ulla Ulrike Valeria Verena Viola Vivienne Walburga Yasmin Yelena Ylva Zelda Zenobia Zita"),
    man: list("Abel Achim Adrian Albrecht Aleksander Alfons Alonso Ambrose Anders Andrei Anton Armand Arvid August Balthasar Baldwin Bastian Benedikt Bernard Birger Bogdan Bruno Callum Caspian Claudio Clovis Cormac Cyprian Dagobert Damian Dario Desmond Diego Dimitri Dominik Duncan Eberhard Edgar Egon Elias Emil Ernst Esteban Eustace Evander Fabian Farid Felix Ferdinand Florian Frederik Gaspard Georg Gideon Giles Goran Gregor Guido Gustav Hamid Harald Hector Heinrich Henning Horatio Ignace Igor Ilja Ingmar Isidor Jakob Janos Jaromir Joachim Joris Julian Karim Kilian Klemens Konstantin Lars Laurent Lazar Leander Leopold Lorenz Lucian Ludwig Magnus Malachi Manfred Marius Mathis Maurice Maxim Milos Miron Mortimer Nestor Nikolai Octavian Olaf Orlando Oskar Pavel Philipp Radomir Rainer Ramiro Raoul Reinhold Remus Rolf Ruben Rurik Samuel Sander Sebastian Severin Sigurd Simon Stefan Sven Tancred Theobald Thorsten Tiberius Timur Tristan Umberto Valentin Vasil Vincent Vitus Waldemar Walther Wenzel Wilhelm Yusuf Zacharias Zoltan"),
  },
  Halfling: {
    woman: list("Aster Bayleaf Bess Blossom Buttercup Camellia Cherry Cora Daisy Dora Dotty Elsie Flossie Ginger Hattie Heather Honey Iris Jasmine Jessamy Lavender Lily Linnet Mabel Mallow Mimi Minty Myrtle Nettie Pansy Pearl Perdita Pippa Plum Polly Poppy Rhoda Robinia Rosie Saffron Sukey Tansy Tess Trudy Verbena Violet Willa Zinnia"),
    man: list("Albin Archie Basil Bertie Bodo Bosco Burdock Casper Clover Cob Cosmo Davy Digby Drogo Eddy Eustace Ferdy Finch Freddo Gaffer Garlic Gus Hal Hamlet Jasper Jolly Kit Larkin Lorrie Milo Monty Nibs Odo Ollie Osgood Otis Perry Pocket Quince Rollo Rory Rudy Tam Tibb Tolly Tuck Wally Woody"),
  },
};

/** More beginnings of family names. */
export const FAMILIES = {
  Human: list("Alder Amber Apple Ark Barrow Beck Bell Birch Blythe Bright Broad Burn Cinder Cole Copper Cran Dray East Ember Fal Fox Frost Glass Gold Green Hallow Hazel Heron Hob Kettle Lark Linden Loft Maple Mor Moss New Night Otter Pem Pike Quill Rook Rush Salt Sedge Shep Silver Skel Snow Sparrow Strand Swan Tarn Thatch Under Vane Vetch Ward Wick Wilder Winter Wren Yar"),
  Elf: list("Ash Autumn Blossom Cloud Crystal Dusk Echo Feather Glass Hollow Ivory Lake Lily Morning Myth Opal Pearl Reed Sky Snow Song Starling Storm Tide Twilight Veil Wander"),
  Dwarf: list("Axe Barrel Basalt Beryl Cauldron Chain Chisel Cinder Crystal Delve Flint Forge Frost Garnet Grim Horn Jade Kettle Lead Marble Mead Obsidian Pick Shield Slate Tin Vault"),
  Halfling: list("Acorn Almond Bacon Basil Bread Broad Cake Candle Cheese Cream Daisy Dumpling Egg Fern Garden Ginger Hearth Jam Kettle Loaf Mint Mustard Nettle Oat Onion Pie Pippin Rose Sugar Sunny Turnip"),
};
