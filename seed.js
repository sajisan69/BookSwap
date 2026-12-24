// Starter catalogue used by demo mode (localStorage).
// The same books are inserted into Supabase by supabase/schema.sql.
// Every book here is public domain or openly licensed, so the PDFs are legal to share.
window.BOOKSWAP_SEED_BOOKS = [
    {
        "id": 1,
        "title": "Pro Git",
        "author": "Scott Chacon & Ben Straub",
        "category": "Technology",
        "cost": 40,
        "trending": true,
        "rating": 4.8,
        "image": "images/books/progit.jpg",
        "downloadUrl": "https://github.com/progit/progit2/releases/download/2.1.449/progit.pdf"
    },
    {
        "id": 2,
        "title": "Think Python",
        "author": "Allen B. Downey",
        "category": "Technology",
        "cost": 35,
        "trending": true,
        "rating": 4.7,
        "image": "images/books/thinkpython.jpg",
        "downloadUrl": "https://greenteapress.com/thinkpython2/thinkpython2.pdf"
    },
    {
        "id": 3,
        "title": "Eloquent JavaScript",
        "author": "Marijn Haverbeke",
        "category": "Technology",
        "cost": 45,
        "trending": true,
        "rating": 4.7,
        "image": "images/books/eloquentjs.jpg",
        "downloadUrl": "https://eloquentjavascript.net/Eloquent_JavaScript.pdf"
    },
    {
        "id": 4,
        "title": "Think Java",
        "author": "Allen B. Downey & Chris Mayfield",
        "category": "Technology",
        "cost": 35,
        "trending": false,
        "rating": 4.4,
        "image": "images/books/thinkjava.jpg",
        "downloadUrl": "https://greenteapress.com/thinkjava7/thinkjava2.pdf"
    },
    {
        "id": 5,
        "title": "Mathematics for Computer Science",
        "author": "Eric Lehman, F. Thomson Leighton & Albert R. Meyer",
        "category": "Technology",
        "cost": 60,
        "trending": false,
        "rating": 4.6,
        "image": "images/books/mcs.jpg",
        "downloadUrl": "https://courses.csail.mit.edu/6.042/spring18/mcs.pdf"
    },
    {
        "id": 6,
        "title": "Think Complexity",
        "author": "Allen B. Downey",
        "category": "Technology",
        "cost": 40,
        "trending": false,
        "rating": 4.3,
        "image": "images/books/thinkcomplexity.jpg",
        "downloadUrl": "https://greenteapress.com/complexity2/thinkcomplexity2.pdf"
    },
    {
        "id": 7,
        "title": "University Physics, Volume 1",
        "author": "OpenStax",
        "category": "Science",
        "cost": 55,
        "trending": true,
        "rating": 4.6,
        "image": "images/books/os-physics.png",
        "downloadUrl": "https://assets.openstax.org/oscms-prodcms/media/documents/university-physics-volume-1_-_WEB.pdf"
    },
    {
        "id": 8,
        "title": "Chemistry 2e",
        "author": "OpenStax",
        "category": "Science",
        "cost": 50,
        "trending": false,
        "rating": 4.5,
        "image": "images/books/os-chemistry.png",
        "downloadUrl": "https://assets.openstax.org/oscms-prodcms/media/documents/chemistry-2e_-_WEB.pdf"
    },
    {
        "id": 9,
        "title": "Astronomy 2e",
        "author": "OpenStax",
        "category": "Science",
        "cost": 50,
        "trending": true,
        "rating": 4.7,
        "image": "images/books/os-astronomy.png",
        "downloadUrl": "https://assets.openstax.org/oscms-prodcms/media/documents/astronomy-2e_-_WEB.pdf"
    },
    {
        "id": 10,
        "title": "Introduction to Probability",
        "author": "Charles M. Grinstead & J. Laurie Snell",
        "category": "Science",
        "cost": 45,
        "trending": false,
        "rating": 4.4,
        "image": "images/books/probability.jpg",
        "downloadUrl": "https://math.dartmouth.edu/~prob/prob/prob.pdf"
    },
    {
        "id": 11,
        "title": "Think Stats",
        "author": "Allen B. Downey",
        "category": "Science",
        "cost": 35,
        "trending": false,
        "rating": 4.3,
        "image": "images/books/thinkstats.jpg",
        "downloadUrl": "https://greenteapress.com/thinkstats2/thinkstats2.pdf"
    },
    {
        "id": 12,
        "title": "Think Bayes",
        "author": "Allen B. Downey",
        "category": "Science",
        "cost": 35,
        "trending": false,
        "rating": 4.4,
        "image": "images/books/thinkbayes.jpg",
        "downloadUrl": "https://greenteapress.com/thinkbayes/thinkbayes.pdf"
    },
    {
        "id": 13,
        "title": "Pride and Prejudice",
        "author": "Jane Austen",
        "category": "Fiction",
        "cost": 20,
        "trending": true,
        "rating": 4.7,
        "image": "images/books/pride.jpg",
        "downloadUrl": "https://www.planetebook.com/free-ebooks/pride-and-prejudice.pdf"
    },
    {
        "id": 14,
        "title": "Frankenstein",
        "author": "Mary Shelley",
        "category": "Fiction",
        "cost": 20,
        "trending": true,
        "rating": 4.5,
        "image": "images/books/frankenstein.jpg",
        "downloadUrl": "https://www.planetebook.com/free-ebooks/frankenstein.pdf"
    },
    {
        "id": 15,
        "title": "The Great Gatsby",
        "author": "F. Scott Fitzgerald",
        "category": "Fiction",
        "cost": 25,
        "trending": true,
        "rating": 4.5,
        "image": "images/books/gatsby.jpg",
        "downloadUrl": "https://www.planetebook.com/free-ebooks/the-great-gatsby.pdf"
    },
    {
        "id": 16,
        "title": "Alice's Adventures in Wonderland",
        "author": "Lewis Carroll",
        "category": "Fiction",
        "cost": 15,
        "trending": false,
        "rating": 4.4,
        "image": "images/books/alice.jpg",
        "downloadUrl": "https://www.planetebook.com/free-ebooks/alices-adventures-in-wonderland.pdf"
    },
    {
        "id": 17,
        "title": "Dracula",
        "author": "Bram Stoker",
        "category": "Fiction",
        "cost": 20,
        "trending": true,
        "rating": 4.5,
        "image": "images/books/dracula.jpg",
        "downloadUrl": "https://www.planetebook.com/free-ebooks/dracula.pdf"
    },
    {
        "id": 18,
        "title": "Moby Dick",
        "author": "Herman Melville",
        "category": "Fiction",
        "cost": 25,
        "trending": false,
        "rating": 4.1,
        "image": "images/books/mobydick.jpg",
        "downloadUrl": "https://www.planetebook.com/free-ebooks/moby-dick.pdf"
    },
    {
        "id": 19,
        "title": "The Picture of Dorian Gray",
        "author": "Oscar Wilde",
        "category": "Fiction",
        "cost": 20,
        "trending": false,
        "rating": 4.6,
        "image": "images/books/doriangray.jpg",
        "downloadUrl": "https://www.planetebook.com/free-ebooks/the-picture-of-dorian-gray.pdf"
    },
    {
        "id": 20,
        "title": "Jane Eyre",
        "author": "Charlotte Brontë",
        "category": "Fiction",
        "cost": 20,
        "trending": false,
        "rating": 4.5,
        "image": "images/books/janeeyre.jpg",
        "downloadUrl": "https://www.planetebook.com/free-ebooks/jane-eyre.pdf"
    },
    {
        "id": 21,
        "title": "The Time Machine",
        "author": "H. G. Wells",
        "category": "Fiction",
        "cost": 15,
        "trending": false,
        "rating": 4.2,
        "image": "images/books/timemachine.jpg",
        "downloadUrl": "https://www.planetebook.com/free-ebooks/the-time-machine.pdf"
    },
    {
        "id": 22,
        "title": "Wuthering Heights",
        "author": "Emily Brontë",
        "category": "Fiction",
        "cost": 20,
        "trending": false,
        "rating": 4.3,
        "image": "images/books/wuthering.jpg",
        "downloadUrl": "https://www.planetebook.com/free-ebooks/wuthering-heights.pdf"
    },
    {
        "id": 23,
        "title": "The Art of War",
        "author": "Sun Tzu",
        "category": "Other",
        "cost": 15,
        "trending": true,
        "rating": 4.6,
        "image": "images/books/artofwar.jpg",
        "downloadUrl": "https://sites.ualberta.ca/~enoch/Readings/The_Art_Of_War.pdf"
    },
    {
        "id": 24,
        "title": "The Prince",
        "author": "Niccolò Machiavelli",
        "category": "Other",
        "cost": 15,
        "trending": false,
        "rating": 4.2,
        "image": "images/books/prince.jpg",
        "downloadUrl": "https://www.planetebook.com/free-ebooks/the-prince.pdf"
    },
    {
        "id": 25,
        "title": "The Odyssey",
        "author": "Homer",
        "category": "Other",
        "cost": 20,
        "trending": false,
        "rating": 4.4,
        "image": "images/books/odyssey.jpg",
        "downloadUrl": "https://www.planetebook.com/free-ebooks/the-odyssey.pdf"
    }
];
