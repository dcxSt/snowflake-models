// Say so when a model can't start.

const complain = message => {
  if (document.querySelector('#sorry')) return;
  const sorry = Object.assign(document.createElement('p'), { id: 'sorry', textContent: `The figures on this page could not start. ${message}` });
  document.querySelector('figure').before(sorry);
};
addEventListener('error', ({ error }) => { if (error) complain(error.message) });
addEventListener('unhandledrejection', ({ reason }) => complain(reason?.message ?? reason));
