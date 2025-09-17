const array = [1, 2, 3, 4, 5]
const string = 'Hello'

// Before: Getting last element
console.log(array[array.length - 1]) // 5
console.log(string[string.length - 1]) // 'o'

// ES2022: Using at() method
console.log(array.at(-1)) // 5
console.log(array.at(-2)) // 4
console.log(string.at(-1)) // 'o'