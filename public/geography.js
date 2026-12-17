const GEOGRAPHY = {
  regions: [
    'Andijon viloyati','Buxoro viloyati','Farg‘ona viloyati','Jizzax viloyati','Xorazm viloyati',
    'Namangan viloyati','Navoiy viloyati','Qashqadaryo viloyati','Samarqand viloyati','Sirdaryo viloyati',
    'Surxondaryo viloyati','Toshkent shahri','Toshkent viloyati'
  ],
  districts: {
    'Toshkent shahri': [
      'Bektemir tumani','Chilonzor tumani','Mirobod tumani','Mirzo Ulug‘bek tumani','Olmazor tumani','Sergeli tumani','Shayxontohur tumani','Sirg‘ali tumani','Uchtepa tumani','Yakkasaroy tumani','Yashnobod tumani','Yunusobod tumani','Yangihayot tumani'
    ],
    'Toshkent viloyati': [
      'Nurafshon shahri','Angren shahri','Bekobod shahri','Chirchiq shahri','Olmaliq shahri','Ohangaron shahri','Yangiyo‘l shahri',
      'Bekobod tumani','Bo‘ka tumani','Bo‘stonliq tumani','Chinoz tumani','Ohangaron tumani','Oqqo‘rg‘on tumani','O‘rta Chirchiq tumani',
      'Parkent tumani','Piskent tumani','Qibray tumani','Quyi Chirchiq tumani','Toshkent tumani','Yangiyo‘l tumani','Yuqori Chirchiq tumani','Zangiota tumani'
    ]
  },
  mahallas: {
    'Bo‘ka tumani': [
      'Samarqand','O‘zbek','Katta-ravot','Achamayli','Navro‘z','Madaniyat','Jo‘robod','Chavlisoy','Bunyodkor','Beshkapa','Qo‘ldoshtepa',
      'Do‘stlik','Bo‘ka','Qo‘chqorso‘ygan','Quldiroq','Yangiqo‘rg‘on','Parkent','Kiyikchi','Istiqlol','Moy-tepa','Jag‘albayli','Yangi-obod',
      'Cho‘lobod','Bo‘ston','Novobod','Qoraqo‘yli','Oltish','O‘rta-tepa','Qoraquduq','Xo‘jaqo‘rg‘on','Toshloq','Dashtobod','Ko‘korol',
      'Mirzabek','Rovot','Baxmal','Yangi-hayot','Ramadon'
    ]
  }
};

if (typeof window !== 'undefined') window.GEOGRAPHY = GEOGRAPHY;
if (typeof module !== 'undefined' && module.exports) module.exports = GEOGRAPHY;
