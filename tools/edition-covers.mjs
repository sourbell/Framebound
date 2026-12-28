// Verified on the Criterion release lists and individual film/box-set pages.
// The same spine and canonical URL must match; never guess by release order.
const artwork = {
  876: ['films/29208-revenge', 'films/db96c5947256e58c76b29162412c782b/fFzRqS2k4qQ7uYfoJgI45cQIQIScQ3'],
  1159: ['boxsets/6276-the-infernal-affairs-trilogy', 'product_images/2023-66e92c73c080113a04de1b72873758a8/G3H3cU3lGSU9KYkzOeqWCA1hGgUvzu'],
  1329: ['films/31102-welcome-ii-the-terrordome', 'films/01c2c29fd62ce2d9d8b5af990525931e/c0ABSj9ZjwerMtMnLPB5d4SGhjGIZH'],
  1330: ['films/28912-christiane-f', 'films/09e4283940fa7fbb5bf2592ee49e09a2/Gd1BebF15zBM37IaYoZcQuuGxnYNLH'],
  1331: ['films/27993-the-shout', 'films/d7d60bd838fdc5fdd1c3c2142993437a/8tUNhpFhPLnKgS9FUKa4HvOEmzDMPf'],
  1332: ['films/35825-frankenstein', 'films/5b29309fc23bff08b74551249155ad09/rsVMHdeRLzglGPHqtyGTXtgwEI78Yd'],
  1333: ['films/36058-kpop-demon-hunters', 'films/9aecc678390ed0ad349572ff77a248ac/hwzqn2pGZCedcS5uAivnwRSYSuNvhv'],
  1334: ['films/35257-wild-at-heart', 'films/e13723eaee3582adeaf8c71bd2368d29/jD6AwbJiUvyjVhVwYExkHWZKtBlZng'],
  1335: ['films/35306-marie-antoinette', 'films/e7bc196265bc5632519280d0987b44a4/4zjLVYrVUJasCpp95tveKWpnvHYMSe'],
  1336: ['films/28167-shadows-of-forgotten-ancestors', 'films/1aa0b00da442a12d517cf420d8137ff9/AZRKtLPvrgGVC28TwnqVLX3xT9P9Yo'],
  1337: ['films/34871-the-right-stuff', 'films/f57a6adbfc6060c76e14e4cb30a1f313/eHpp8ZGmBGJgYzX7kExRr0qKsA9aIS'],
  1338: ['films/33811-the-english-patient', 'films/b55c2d071de78fe2fd498132f4e484d6/VefP5crRuLksulnrcRT63atjYXwFgU'],
  1339: ['films/34209-grizzly-man', 'films/e959fd98b78bc6db54e4c748de316f43/FBFW9QLdJHKYwygCPl3nCz48qoxiwW'],
  1340: ['films/29034-the-shop-around-the-corner', 'films/219df6dcc949f7a2a2bb2fead57a9a70/TcEWA4KUF73Ssfsz8nw5dOz5GkXIg5'],
  1341: ['boxsets/9179-martin-scorsese-s-world-cinema-project-no-6', 'product_images/2164-3562748140804afe9d46711d39705228/2OiufWHYlNkuwhrzH3nysNRtQl9oDD'],
  1342: ['films/34864-deliverance', 'films/ab89c24886db02b0cf224719260bf8da/NT7wt6HoXMwVBxlL2qcovIQh6fNBln'],
  1343: ['films/28856-career-girls', 'films/721309682c11851f6e2e85454a64a4e1/COcWU6LWIywX62NstofyTG4bGIwVD7'],
  1344: ['films/29200-chocolat', 'films/e822b3b4ba69ae3b8df13f24f278399a/FJstIp3BDhwwxfCAGh0m8r3HE0y9Su'],
  1345: ['boxsets/9363-victor-sjostrom-s-hollywood-masterworks', 'product_images/2166-1427f9b8a8fcaa52b636d1624fe26560/va7mADtepysAt6AHG4PdkJPce6Qt9R'],
  1346: ['films/33768-kung-fu-hustle', 'films/12618c7370c4941719ff6719579337ad/uqxFjvrJa9yBlg1EMT9I0IxFQ9NEX5'],
  1347: ['films/28992-ruggles-of-red-gap', 'films/0007336572d8f839c6bc052cb60b8ea2/4eROfGmNGrDayYrjJFp8Er3MrSeJur'],
  1348: ['films/36010-jay-kelly', 'films/270d29b7c7bbeaa5a171e36ef6029376/xYszuFpy1B97gsr754FcLEFve1cxVy'],
  1349: ['films/29271-the-sweet-hereafter', 'films/864770031b437e1343f539756690e90b/SzoDqkKteSQInqXnXuyWEQ944i5VMO'],
  1350: ['films/35285-the-shining', 'films/ccdc77fc2dadda23bd4f00d130555696/ZomHTD2JwsIdDplS0ZqObi8Z1Vyskl'],
  1351: ['films/35226-good-will-hunting', 'films/2e5f630934623537e238592ecb93adb0/dtBYAa4i6mAmWYplqYM5oYnTpy72TH'],
  1352: ['films/36199-gunman-s-walk', 'films/8eebf31e503998a756aa416878c5b32d/NTbqmAa17Q064B914MPXjOuoYH7Ety'],
  1353: ['films/35480-michael-clayton', 'films/72851934e7a1b8490667cba2523d2203/Hj8hp7uVciwaMoBRCtqrpRm1P9DC58'],
  1354: ['films/35811-i-shot-andy-warhol', 'films/fa9fa64724308ccff70f6da6492937bc/7k10XwnyyWXudoW97tcldZqeIQgSg0'],
}

export function verifiedCover({ spine, url }) {
  const pair = artwork[spine]
  if (pair && url === 'https://www.criterion.com/' + pair[0]) {
    return 'https://images.criterion.com/' + pair[1] + '_large.jpg'
  }
}
