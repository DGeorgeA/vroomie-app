/* Vroomie sound-check report: one shared layout for the in-app view, the PDF and the vroomie.in report page. */
(function (g) {
  'use strict';
  var LOGO = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAYEBAUEBAYFBQUGBgYHCQ4JCQgICRINDQoOFRIWFhUSFBQXGiEcFxgfGRQUHScdHyIjJSUlFhwpLCgkKyEkJST/2wBDAQYGBgkICREJCREkGBQYJCQkJCQkJCQkJCQkJCQkJCQkJCQkJCQkJCQkJCQkJCQkJCQkJCQkJCQkJCQkJCQkJCT/wAARCADcANwDASIAAhEBAxEB/8QAHAABAAIDAQEBAAAAAAAAAAAAAAYHBAUIAwIB/8QASRAAAQMDAQUEBgcECAQHAQAAAQIDBAAFEQYHEiExURNBYYEUIjJCcZEIcoKhscHRFSNSYhYzQ1OSk6LhJJTC8DRjc3Sy0uLx/8QAGwEBAAIDAQEAAAAAAAAAAAAAAAQFAgMGAQf/xAA9EQABAwIDAwkFBwMFAQAAAAABAAIDBBEFEiExQVEGEzJhcYGRodEUIrHB8BUWM0JS4fEjQ5IkNFNygqL/2gAMAwEAAhEDEQA/AOdqUpREpSlESlKURKUpREpSlESlKURKUpREpSlESlKURKUpREpSlESlKURKUpREpSlESlKURKUpREpSlESlKURKUpREpSlESlKURKUpREpSlESlKURKUpREpSlESlKURKUpREpSlESlKURKUpREpSlESlKURKV+EhPMgfE1Odm+zd3V8l6ddDIg2GEkOSJATuqeJ5NNEjBUcHKuISAT0FYveGi7l61pJsFF7Jp67aklmJZ7dJnPAZUllGQgdVHkkeJIqaxNjq44SrUGpbVa882WSZLo8OGE5+BNWIxZ9Q3+09hpGyJt2nG1lDSUSERm3SOaluLO8rxVhRPhyrGZ2M69uKilm+2W3IPMW5Dzy/NzdBP+KqifFWNOXMG9p/k+XeprKXS5uexaKJs10BHRmTO1LPP8TbCWUHzUB+NZI0psra9Ry33vPVdxZB+Xaitwfoo3qcrtJuqVuqPMuRsn/U7XqPogrxx1Kf8Alm//AL1o9vadsp/wevcjf0f/AEFozoDZhOG6yvUkVR95C23x8krUfurAmbErBKOLLrdht0+yxdGSwonplQSPxqTO/RFmI4saj4+MVH5OV5L+jprq0pIgaqCkfwPMO7h8gVj7q9+0Wt153xa4eZBTmmn8vgQfRVjqTZJq/TCS7Jta5EfmH4p7RKh1HefIGocQQSCMEHBHSui7Ppjadpcltr9lyEH2kwpYa3/rMOpCF/IHxrF1VpW16hdbj6qsitN3h9OWp7ICWHj/ADHJAPUEqHimpFPi0Uhykg9hB+vLsWL6MgXb5rn6lb7V2irtoyd6PcGctLOGpCB6jn6HHHHmMjjWhq2a4OFwoZBBsUpSlerxKUpREpSlESlKURKUpREpSlESlK2WnNO3HVV3ZtVrZDkh3JJUd1DSB7S1q91IHEn86xe9rGlzjYBegEmwWPa7VPvc9m32yI9MlvHDbLScqV1+AHeTwHfV46O+jpaYzLc3Xmo40XI3vQYrwBx0KuZ+yAOhNSHQWirRp+3FERThhuYD83BQ/dVDuHehgHkkcVczmpwi1x20bxjsQkHiENoG/wCZPKoQZUVQzNORnZ7x+Fh58bbFk58cWhFz5D1WLaWtkWjkD9kWGM86nk96Cp5wnrvrFazarqZFz0XMurCXW4iGC4G8YWlAWEEYHI4B+det6btDTDr0hC1IbSVqUp1XIDJ5GonpO/WzU9sm6cnJKGH0OsKbTxKWnckYJ5lJJ801pmw7mW85nJ47PS/iSs6apzvy2svXT+2W1NWuK+5p+a6hLYSw0642hDaBwG6gcAP/AOnnWye+kjHaG6LDKCRyCX0DHliqe1DbpOmLg7abgN12OAlKk+w4jHqrT1SRxFaFcptR9Y5rD7r0Dru94335jr5rGTEpyfeA06lfCfpK28n95ZLkPqutn8692vpI6dWcOwryz49khX4Krn2JDlXaWY8BlTq8b2M4AHUk8hW6a2fXZwZdkRGfDeUoj5Co0nIzDnb3j/0fndBikrdoHgr7h7ftGSCA5dpEUn+/jLSPmAaklr2naauhAg6ltjqjyT6QEq+Rwa5nGziT710a+y0f1r5d2cAIUp66NlKQSSqPnAHnUGXkNBtgqHtPWQfkPitgxf8AWwH671163c/T09mtba2ynJUcLGPCojtJjaUZ0ut66JaiNg7scDeU645jkgDJK8ZPDu58KgX0c7U5D0ZJuiluE3SYW2kqUcBpvhwHdlRV8hWXKU5rXUsy7FxoxILqoVvQ4CU4QcLWPrKB49AnpVHhWGvqa+WifJmbFtfaxv1bba6dysJavmYWzNFr7t3eoXpfUtsu0ZyzXxszrCpwMMvy0f1Cu5Dm6ThJPIggg8RjjWv2ibCnrTbHdR6TL822M5MuC4d+RB6nI/rG+/e5448edbe4acVo7U5XMjIVpu8jsZSEHKGyTz8CFYIPdmpDo/UtxiPzrAmX2N5s6ymO65xElgcUpWPeG6R5E94Fd5UQPpgHwm461WxTCoJD9CuaqVZm1bRcNDX9MNPxFRID75YuNuxxtkvvTj+7VzSeXd3iqzqVDMJW5h/B4LW9pabFKUpW1YpSlKIlKUoiUpSiJSvSPHelyGo8dpbzzqw2222neUtROAAO8k1b9n+jDqabES/c7xabU6oZ9GVvvuI8Fbg3QfAE1Fqq6npQHVDw0HiVmyNz+iLqooUOTcZbEOGw5IkyHEtNNNjKlrJwAB1JroHSmkoWlYDlkbUh5zKTepiOPpLo4iK2f7tB9r+I1qtN7PXtmL8iZJlQ5l+lFUe2OMEqRGYxh2VggEK4lKQeXHrUz0q3FQguoH7iGdxtJ95w8So9T3/E1HgLcQfzjTeJuzg53o3zd/119lcadtjo4+Q9SpTEBiIEmSAH8eo33Mp7gPH8K11xvRyfWzWBdLwVlQCq0LslTisk1dqrLrrU7Qb+pm1dgFnekq3SM+6OJ/IedQ7SEN1wTrwFqQpnDSV5wB7yj5cPnXxtBuBduoj59VhtKfNXrH7t2pDpGDjSLbR4GWhxaif58gfdijmgtsV60luoW4gXKw7WrI1Aub/o81gFMSclI3kK70kHmDzKD8UkHnWerdHXjR04RbnHwhwkMyW/WZfA/hV16pOCO8VoC5cNKXIp3HGCDgoWOCgPxFW5ovaZAvUE2PUjCZ8J9IStp0b6+HIoz7eOmQsdxqvPOUmo1Z8FYjJUbdHfFVzpS7C03tp51QQ0rLbpPck9/kcHyqeHWth390XFHTO4rHzxWHtA2Ru2uIdQaXeVc7M4kuFKDvuMJHPB99I7+AUnvGONVeApQ3hgJ6k4BqdHKyVuZhUOSEtNnK8mJDUplLzLiXG1jKVpOQRUc11f2LNZ32CVGRJZWltKfdGMFR8K0Wk9XxLLa1RJYfdUHCpHZAKABHiR31qb/Na1jqm3sRA6G5TrEVKXBhQJXg8PtV69wYC52wLWxhLrLpSytjROy22I4IXbrP6Qr/1VIK//AJKqutJ6wiW6FFgKZdQlpISp3eByrvOPjVgbY5Qh6RuEdrALy2IiBy4bwOPkk1SekdPX7VLy0Wa2vzA1jtFpwlDf1lKIA+Ga4PkM5vsk9dMQM79SdOv4uKucWBzRxN3D4q1dYSIty0vJbkONpa3N7fWcAAjnnzz5VXqbm8t6y6hjqHppj9mpR4770fjj7TZWPsipFedDa8XaERJFhdcjstKTmM6h1SuGMkJUT8hVd2iW9DsMpD6HGnrZMblBtxJSpOOC0kHiDu73Cu3jlhqGERuDh1EFVTQ+NwJFldNyNuet5vKmi/ZZ8ZLF1YHHtYS/ZcH/AJjCgePPCfCuc9W6bk6R1FOsslQcVGcwh0ey82RlDg8FJIPnV8aAuAftc62KAcTDcJQg8Qth7u+AWAPtGoNtLsiZ2mW5rZU7L028i3vLPEuwXcqjLP1DvNk/Cq2MGJ9zxynt/Kfl4KxeQ7Z2j5+qqmlKVPWhKUpREpSlESlK+2WXZLyGWGnHXVnCG20lSlHoAOJoikGzq9xNOa2tF1nYEeO8SpZGezylSQvyJB8q6Hha0ulz1E3arW0HLV6IZUy4oQp5Iaycob3TgrOMDmcnlwNVtsu+j1qHUN/hP6qtUm12IZde7ZQbdfA5ICc7wySMk44Z7661tttsljhtQrbb4kSMyndbaZaCUpHgPzrk8boqaslEpcCQCNToL77DaR4bFY0tS+KMxgbTfrXMl2uF7uc6VcXbBeA/IPZtNIhuEMsJ9hscOnE+NLVe7jarV6O7pnU63lOLWrctjhHHlxx0FdSuS4yxurbQodFAGsVXoOchlKfqqKfwNSmYuKaNsMJZlaLDaPVRZKbnXFz73K5ZkamuZJKdHaqV8besflWC9qa//wBlojUB+vDd/JFdZ9pDHuHzWT+dfJXCP9kP8R/WtbuUkg2ZPF3osRh7OtcOXi26lust6UvTF9St1ZWR+z3cDw9nuAFfMwarkxY8V6y31DDDYbQ2iA6lOB1GOJ8a7iPoJ/sz/jP615lEA+6ofbNaHcqZhuZ/kfRbBh7OvwC4KkWu5EYftF1SP54box91YPo8yIvjEmhIOeLC0kHry4V329AhOnKXX0n6+RWMu1hPsPtr8FpI/A1HdyyqGnWFpHU/9rra3DIj+cjuXLWzXapKs09EWctxxp5SQptwKQmQeQyceo4PdX38j1rYbXdn8FqGNZacbSbZIBW+0lG6G+OFK3fdIPBaeQPrDgTjoWfDisp/4iKwVHkpD2D8iKgMK5W626oesaXS3BuyhkOlKvRJXJDoH8JOEq4cjxr3DOUbJqnKxmU8Lk93RFurapU2Hkw5ib23/RK5WVIjE8HmwfrVK9kUVN52p6ZjgpWG5fbqxx4NpK/+kV0y7JsKR6Pc7PZWZbZU28iQyg4Wk4V3cs/ca/YECzR5KZ9qtdlYkJ9VMiJFaC054H1kjIyK0YpyxPNS0roS1xBbe9wCRa+wLCDBXm0gcLbVB9u09xUW1w2lI35M5bnrKCR6iDzJ+tXvsp2nac0fp+LYZyW2Ja3VFTqlIW2pa1nHFKiRzAyRX5tT2fu69EFLU9URyKpZH7rfCwrHiMEYqIWbYLaGlIReJ91edCjksOIbRwPDmlRqvwypwx2EMpKmQtcCXaDfqBuIOhU2qoqn2kyRtBbYDU7tOtX3M1ShY9fsEAeAFU7tjMS7zIcuKgOTJTLseSW07xcQnG4pWOZG8oZPd8KsWLo20kJLiJEgjvdePH/Dis1/S1mix3JLFqhJeSB+8U0FqwDyyrNVOCVkVBVe153OsDcAbdN9/HYpNbSsmi5mNtiSNTu8LqltmpnRLpDZlNOMLnRFRFb/AD39zeRw+ugVNNP7OL1qadcHVxuzs11tz8FanDgLSr12nBniShYGMA8zxqVazlMKslpmMFsLt9zhuOJQMbuVAEcPial+h5CY1jWys4TBkyWCeiUOKx92K7v7YbUxOmYLB1h2W1v2qkfSOisx20Lg2XFegynoklBQ+w4ppxJ7lJOCPmK8q6b2g/Rv/pjOmak05eWWbhPWZLlvko3WytQyQhY4jzB455VztqHTl20pdXrTeoL0Gaz7TTg5juIPIg9xHCrukrI6hgcw7VDkjLCQVraUpUta0pStrpTTc3V+ooFitycyZrobSSMhA5qWfBIBJ+FYucGguOwIBfRSLZZsnvG1C6qZiH0S2RyPS57icoaH8Kf4lkd3ma6p0NpvQGz9H7P02ID9xA3XZTjqHJLpHPJ7vgMAV9af0zZ7NpyNbWgpnTcNaY0eOjg5dJBVgrXy3t5WQE8jgk8MYgeo9pttt+t/6DX/AEiizpfW203LjTQ4uOpYy05gJCQMlPsnI8e+nmp6qvizRPyA7NL9hOot59y3hzIjZwurbeu63XXCpRJASB55P6VjqnrPWtPAkPLUyJO4HHozbuE9QPW/EVnjnXxWrxOpe733aromwMaNAvcy3DXyX3D31+JTmvRDBNQuemfvK9OUL47Vw+8aby+prKREJ7q9UwSe6tzaaofxWsytC1+V9TT1uprZiBXhOTGtsVyXLeQyw0Cpa1nAAr37PqEEzSbBYe8UgqKsJHEkngK0a9QTLo4pjT7CZCUndXMdJSwk94Seaz4J8yK19zmSLwhl+dDlptklW5BtrfqvXFWMgud6EY48ccOJwOBzbmhqyQt/UV0nNKaaDwtliYWQwz3b24N4J4H1lKSDg4AxV/hHJiqrblmwbSb2HVpqT5DfwWM9XHB0tSvRrSzbyi5eZky4rV/ZhRZZHhupOT9omtFq7RtvatcpVqt0aNvpysJbG8MccpVjIPnXtpTU+kdX3BVu0zqi6w7uUlTcK4KVl0Did1LhUhfiAc46c6k7Ly5jUqJNZQ1MjEIfQnO6oKB3VpzxCVYPA8ikjjjJmYnguJYO0VGYOYCOjpbtH0F5TYiyZ+U7+K0umL6mYq13SQlDqLi0qDNzn/xjI4L+K0YNSxywWO4+uI4afHFLiMBQP1hx++qus4XDZ1NaEDK4Zbu0UfzNKAXj4oUPlVjQpaFsolBeGlJC97wIzUvGp2B0NTkBbINdNbjr2/wsWROa50YJBBWucs8uO4tshThSCrcI9fHUdyh8OPxrB9HQ6pYI4ghQ8x/tW+Xqx9txJZZZ3UeyXE7yv9qx5hjzkruUdKWVjAfZHIEngseGeBHWucfBBlLqd5JG4i2nVxtv2aa8VaRyTCwlC8Y3qJAr3lLBhuj+WtaZrSPeJPhXhJupUytKU4BGMk1hFIACFu5klwK0epY9wb0nPW+5ETFUWVIDTfruKDycbxPeKkUSWtEO+RUHCnrw+2PgSnP41HLxIeuEKHbt4lMiZGZSgDnl0H8q2mmXhcbmtzOUyb1Id+yFk/8ATXRwvJwtzW6XcB42uoU7P9SCdwJ8FLGi7FkpbBOc4AFaHa9oq07TdPLt4Kf2/DQpcGTu++BxaKu9KuXxwa3F3m+jyH3knin1UfGqovG2ywab1Y1YXlSFvJcSh6Q2B2cdZ5BXHJPLOOXzqFgk9XTvdHRtL7EnsA3/AF2b1plp45GB8pt6lc1rQttakOJKFpJSpJ5pI4EGvyprtktDdo2i3YMpCWJikTmwOQDqQo4+1vVCq+vU8wmibK3Y4A+K5l7CxxadyVen0b7J6FbtR6xcaJcZZVAiOcPUUU77iuPfuhI+dUXXWeyC1/s3ZPp9rsd8ze2nOoI4L31kAH7KQKpeU9Z7NQOdxsPFSqGLnJQFqPpMXy56f0Ro9+xSHozca4Eh5o4KHUNfujnr7ZqpdnVh1JtH2gQL/flLeaQoPvyXPaeKBhJPU5xx8B4V0POs0ifaX7FcY1vutpcCUpanIc30hPs7wSMFSe5aVJJxngc1+aa0zb9KwfQ7bFSyjJJ3UkZ+ZJx5n4mq3F+WFJHSH2N13uGmh0vvPZ9aardTYZK+T+qLALcXJh51lt6EkKlRTvtN5x2qcYUjPUjGPECvK3aghXIKDbvZvIO64y4N1bZ6EHiK9wpXiK8Lha7ddylVxgMyHEjCXuKHUjwWnBr5IzmyMsniF0eW2hF1tGpA5gg/Cs1mW2OdRA6SiA5i3O8xOgTJDgH+NJr7TpmeP6vVNxH147R/ACt8WRhu2Qd4P7rS+Nh238FOWpbPUV7emNJGSoAVAxpm7L56tmAeERuvVGiA+f8AjdRXqSO9KVoaB/wpz99W0VYQNHDz9AojqaLe4+CkV51rZrG0FSZKVOKO6hlv1luHokDiT8M1qoNnuOrZjV01GwYsFpW/Ftau8g5C3vHvCPM8cAZtl0xY7E4XoMBtMg8DIcJcdP21ZNbv0mpQqGu6RWokMFoh3nb3cFqLMhFw2hTnHzkwIzTLCD7u+VKWfPcSPKud4n0nrjpebqaNItbcx65T3nC8tZC439nu7uMLCUpACSRjHjV93VM603xN+tkdcrtGwzLYb/rCgElLiB7xTlWU8yFHHEAGi9p2xyw6r1DKv+mtQWm3vTVl6ZAuDhaSh0nKlION5OTxKVJ4EnB7h9J5NVcEtE2OMi7b3G/aTfv2+Sp6tjhJc/Wio6y3q5f0rtcu1KdExqayqMU+0V743eXeeXnXddzcbc1ddXGiAGYjLDoH94XFrA8k8ftDrVQbMtl7GmRHkBUG93CG+ZEV5lhaIUV3GA4t9QBdKc5ShA58ehFmJhNw2lAPPOyVqU4/KJ3VyHDzWoDh3AAe6kAd1VPLHGIGUjqQEF79LbbC97ngpOHUrnyhw2BRdpbcbabCQ4cNXALhrHg4hSfx3a2Fgnr/AKNxIiyd6NvMLzzJQop/Kopql4xdSQJPbrCmpDaytRzugOIrZ6iuMTS8jVXauuKZt0lb6UpJTvBwBSUjxKjjzrnXU7qnBo2tFy0jz0+avnZY6y7t4+A/ZaPaFtatWhFNxltOTrg4nfEZpYTuJ7lLUc4z3DGTWw2Y7VbXrYLDSFxX0jckRXFAncVwyCOY/SqLlwrTMffn6pefl3SYrtXS0oJ7LPIA+AwPKsLTqzoLWtquUSSp+2SnOz7TkSgnCkLHcoZB+RropORsMNFdn4wF730J4W2W3cVWx406Soyu6B0/ddQySph5xpR9ZCik+RrDkyMNkdeFe11d3pKXQc9q2hfnjB/CtPLloRvKWoJQ2N5RPdXz5sV3aLqmnS5WQzMRGubc1zBatMd24r6byU7jQ81qFZ+hAqA1am3Dlxtlx1fiojj96qjMtbi4rdqKd2TclomzUnmzGR/UtHoVE7xHwqSWt/duB7ghnHzUP0q7xMGlpIqcdLpHt3fFVtO3n5JJN1rD5rK1lff2Va5U44JZbU4Ae9XJI+ZFcvaqi224R3AzEU3PbSt4TCTmaoHLhOeB45II5EY76u/azP3bGiNvkelymmeB90ZUfwFaLaGiNcdm+lZiG0IVFgmS2hIA3UB0DH+WvB67orquQtII6N0xGrjbuH7kqix2T+q2IbGjzKr7aHOVeIOkbqvi7Isjbbh6qbcWj9Kh1SDUSinTulY6ubMOQny9Jcx+FR+ujoGZIQzgSPBxAVfUm8hPG3wX4TgE9BXY+lblJseldNsxHdwItEUYx1bBP41xwRkEeFdY22WHtN6fdSeCrVFwfg0kflXNcsy72aPL+pWeCMa+VwcL6KbNawlKH75lhzxKcV7DU0df9ZCRnwqHNyCBXsmR4180e+V3Sdft1+K6M0MO5tlKXdRWtoJL6Es76glO8QN5R5AdTXsLnbVdU/FJqFz4sG6R1R58ZqS0tJSUr7ge8EcUnlxHEYqEOxdZ6Nlqdg3WbfdP88OMCTLhjotAwpxH86ST1ArbSYcKs5A8B3B1gD2G23tt2qLUQshGYg26tbK7BMt55PIHxSf0r0TKid0iN5j/AGqrbJq2XfUJ/Zc7St0dPNlFyMZ5J6FtwbwNb8s63SkK/og0sdUXVoj8KnO5JYkw/hX7CPVRefpD/c+vBTlEljuehH416CUgDPaW/H1h+tVLfdY3TTzZXdI2n7XjulXlBV5JQCT5Vp4s/XOtiEtvMWSzOe3LMNQcfR0ZQ76xz/GpKUjuzyrJ+AVlOznKkCNvEuHkBcnuCwDqd7ssbi49Q/gK9BK/mgf5g/Wvr0nqYH+YP1qCWuGzaILUJh19xpkbqFPuFxePFR51l+kJzzqmdMQSG3I7vRS/s/rUuVIbPtGD/m/715OSoiiC4qEojkSoqI+41FvSB1r4VJHWvOedtA+vBZDDwdpUodnWpQy88tahy3FKVj51o7jcYICuwS6fjWrckisQKcuEtMGE2p+QsgbqeO7nl58D05EkgAmtsFLJVyNjY27jwC3tp46dpe9xsFE9Ssu3CQ8I6UqeKCEBSt0A564PKtTtvFytvo06VIhOM3ZLEl0RUqAy22SlJyTnJOe72eVWBqjZ2qzR0XC5XAhtKkqeSlwobQnPHKsZV0wAM8gDUN1LrXS2poduju6Yu1zZt7SGW5UaNutlST7acc/hnur69gOESUcWWex2EdX1ouYxSvZUPvFcblpNm2zXTur4N9TdA7KuttY7Z/LykIbXulXYp3SPWHAKUc+sSAOHGsNRWv8AZaZNtadW9EdaTcIDqx63DPA494YWk+Iz3irp2Zps2noOoZlguz09iZvrfEhG7JjqIOUrHeM8lDhk451X+rtPXC3aI0rdbpHMaStZQppXtpbcSCN4d2d3IHjXSg30KpzpqFazM96ZYrK9HZekvSIaVBLTZWfu+NYL8xm1yA1LbRMuCVBTNsQoK9fuW+RwSkc9zme+tZFbuD+kdOxo9zlxI3oZQ82ysp7XBAGcVm2q1Q7S0osoS0k8VLWeJ+JNfKYjSUgLyM0lzpuFiQF3LhPP7o0bx3lZ9thus9pIlumROluhyQ8feVnOB4DurKhy8TJGDyCE/ifzr0hR37humIw68kZO+EkIPDHBR4Hn3V4S7Fc7Iv0iYwUsSHAEuAHCVYwEnI8OdU80hne50h94qfCGRgMatFrB5iTq/RsGWlDkdyY666heN1SQlIwc8McSKkesLXHj6OvrDcWIzEFp9HhlskqbQkHLeT37yAcdAKrHam4uZq2zW9nK3vQnQlCeZUskAee7Vu6wtEKDoS4ITNMl+2Q5i3UE+wVMdmkfM5B/mNfUeTcfN4bEO0+ZXE4s7NVvPZ8AuX9QTESXILDZJRFhtt5I5qUS4r71/dWqr3n8JbgPu4T8gBXhVq1gaLBQy4u1KV0RoK7ftHZ1ZXEq3nIjbkNQ6FCju/6Smud6sPZPq+NaPTLNcX0sRZSkutOrOENOgY4nuChgZ6gVScoaN1TSEMFy03VjhU4hqAXHQ6LTan1rqZF/loReZsJLK9wIbbJRyzkkfHpW/wBmuuL1eLyq0z796T2jSlsrBKVhaeJTggZBGflUxvWh9OajfM6WzOhy1pAMu3PYS50JTyPka11n2YxYN6iXCJrF5xuK6HC1Ki5UruKd9OcZBxVG/EMMlojC+PI8N/TfUDiL7+KtfZqxlTzjXXaTsvu7OxRSbtb1tEukuM0IKm2XVNhDm7vDBxxyoH7qyGNtmsmSlS7LHcIOQptKgfIjNSPXOyNOoJ6rraJ1jTIdADzEkkBagMb6VcCM9DUNc2JasaOUWa0Sh1jXDGf9VSqR2A1ELTI1rXW1B018lGqDiUcjshJF9NhUmTtV0tqQA6z0c05Ixgvvwu0P+YkBfzr9Nw2IBJX+yIqSeO520tI/w71Q93ZTrSPy0jdMDvjzgr9axXNCasZ9vTWrEfVXv/8ATW4YZhp/29UWDg2TRaPaqn+5CCetp+SmiNq2zvSzqXNOaXi9sk8HmooCx8HHMq+RrLH0krao7zlmmFR5kupJP31XStPahj8FWrV7fxj735V4Kh3hvgpnVCPrQQfzrZ93sKl1keXniX3PxXgxKsZ0GBo6mqzx9JCynnapo+0n9alcTaM1OsSb6zDJt6klXal3GMEggjHMEGqEZt94mPJaaZ1G64o4CRbhx++rXnWCfbtmiLQht5+Yhha3ezAUvfVlRAA4Ejex44qlxjBMMpubbDtc4A+9fTedvYrPDq6qmLzKNAL7N68lfSLsIJAt85XiCnj86z7Tt30xc5CWHjJgqWcBbyfUz4kcqptuHdVABMfUqj0TCArIb0pqa5ns2LLqt/e4YLGAR8qtJeS+EBvSy9eYfNQWYvW36N+4ro+Zc0ojl1KwU7uQoHhjrVg7HLS2LQbu4gGQ/wC8efrAKP8ApKE/ZPU1QVujXKyaPi2655TMZZ3FpKwso4nCSRwyBgGrb2e65RF0cyneAU0E8PAtp/NKh5VC5LUTI55CDe2gPHXaO1S8bmcYWaWvqV67REp1ptLsmkJS8WxCHJspoHg8lAPqHwJwD4KVWj2r6fVYVRlMtjs3/UZSgYAx7qQOQHQcqjGpdbFGs4urWlfuoy3IkzcHFDTo4L8lEg/Z61YugHk3zUMe6XMpnIZQoQ1r9dLW+ACpHdxAFd5awXLb1U8vTl209CRrJDK0uQVoD6VDAfjqISpCuvMYJ/IY8tsd1i3DSbkVpbjj0SWy4tShkALJ3cnvJSc/Crt283uFE0c9p5hDLtyuy22Go6fawVggkDlkgAeZ5A1Sm2K3NWvSTzCFhTj11aiAjkoMMgEjzNGnULwjQqZ6H0wm/wCmbU6/NMOPGjp3ikJBVvZPtK4Dl0qTD+hWm1BwIE2Sn31fvVZ+svgPIVz1L2suQYTVvt0dSgw0hkrWd1OUjGQOfWohc9ZXu7bwfnLQg+416o/Wvn0XJ+qlkc51mgknXU6nh6rqJcRga0DMXabBoPH0XSepdu8CzoWlhUaGQCRujtHeH/fSqY1Nt+n3h/LEZ19IUFBcpzmRyOBn8arnJKt48Seee+sRyMtCiUJK0d2OJHxroKTk5Ss/GJeevQdwCrZMUkH4IDfM+JUgtGqbg/rCHfpr5cktvtOAgeyEqGEgdKubVsyfE05qGZLUlEe9SG24ISsEuxkbpU4QOQOAPivHMGueWlKQsEJUCD0NSefqeVOtjcRbbTZwN5SEYU54q/7510LWtjaGtFgFVOc57iXakrSvL7V1a/4lE180pWpZpX2ytKHAVjKDwUPCvilEWzeYlRmS3FmyG2HBndbdUlCh8AcVpJDD0X12nHEEHiUqINZzct1tvst7KO4dPhXg72jgOFpPgQRW0FnBYe9xWTbNW3WEns1XKcEj2SHlHHhz5VnO7Rr+gBEW5Pq48VOpSrPgARUd9CXn2mwPP9K92Y6WTvZ3l9cYA+FaJKanf0mA9wW5k8zei4jvKmEPafqeKhKVymHVj2ipkDy4YrYNbZtTNd8c/DfH4KqCUqC/CaJ22JvgpAr6kfnPirHa266kbHFtB+D7g/OshG33UCebKvKUuqwpWg4Dh52xDz9VmMSqf1+Q9FaqfpBX0cCw7j/3J/Svo/SBvCvaYf8A+Z//ADVUUrD7vYd/xDxPqvftOp/V5D0Vsp2/XJRw4zNA/llf7Vnx9rtuubZEy4To6scUvqUofMZFUvStcnJqgcPdbl7D63W2PGKhpuSD3ella1z15YHkFCZi1j+RpX6V+aV1pDffk2+I44EoHEOjBUk8cpHeAST8FHwqqq+d96M83LjOKaeaIIWk4I6H8qmUOExUrrxE36/4WqrxGSoblkAt1K1JrM6HcFy4qEvIcG6404ModSeYPUEVtNORbitwiyXC96eSebDbgcaH1SVBQ8yahll2nJabS3c4xyObjKQpJ8d0kYPwNSZja/ZoaN6O04t0ckhgjPzVirXMRtBVdl4FWfYdO2/SQXqa8TZN3uqArsXJat4lZGPVSO/qeJxwz3GsNrtzfU5brVJcUp2F2kmTn3XniFlPxSkJz4qxWytm05yUDcw5ATJSMsmXvKVEUPeSkeqo9M4APd31WOp7t+0ZbjgdcdK1ElxZypwk5UonqTXoBHvOWNwfdC0RJUSTzPE0pSta2JSlKImT1NKUoiUpSiJSlKIlKUoiUpSiJSlKIlKUoiUpSiJSlKIlBwpSiLyVHQeKSpHhzFfgjqBz2qfjg17UrLOV5lC+2nC2nid49AMCvlaytRUo5Jr8pXhcTtQABKUpXi9SlKURKUpREpSlESlKURKUpREpSlESlKURKUpREpSlESlKURKUpREpSlESlKURKUpREpSlESlKURKUpREpSlESlKURKUpREpSlESlKURKUpREpSlESlKURKUpREpSlESlKURKUpREpSlESlKURf//Z';
  var SITE = 'https://vroomie.in/report.html';
  var MAX = 60;
  var FIX = {
    'engine knocking': 'Fuel quality, ignition timing, and pistons and bearings',
    'alternator bearing fault': 'Alternator and its bearings',
    'timing chain rattle': 'Timing chain, tensioner and guides',
    'misfire': 'Spark plugs, ignition coils and fuel injectors',
    'water pump failure': 'Water pump and cooling system',
    'intake leak': 'Intake manifold, hoses and vacuum seals for leaks',
    'pulley misalignment': 'Drive belt pulleys and idler bearings',
    'exhaust resonance': 'Exhaust mounts, pipes and muffler for leaks',
    'bearing fault': 'Alternator, idler and tensioner bearings',
    'belt issue': 'Drive belt, tensioner and idler pulleys'
  };
  var NO_MATCH = 'No known issue sound was matched. This does not confirm that the vehicle is healthy.';
  var INTRO = 'Vroomie listened to the vehicle and compared what it heard with known issue sounds. Use this report to explain the sound to your mechanic. It is a screening aid, not a mechanical diagnosis, and it does not confirm that the vehicle is healthy.';
  var FOOT = "Sound screening only - not a mechanical diagnosis. Times use your phone's clock.";

  function fix(type) {
    var general = 'A general inspection of the engine and the parts around it';
    if (!type) return general;
    var key = String(type).toLowerCase();
    if (FIX[key]) return FIX[key];
    var flat = key.replace(/[^a-z]/g, ''), best = null, len = -1;
    Object.keys(FIX).forEach(function (k) {
      var words = k.split(/\s+/).filter(function (w) { return w.length > 3; });
      if (words.length && words.every(function (w) { return flat.indexOf(w) >= 0; }) && k.length > len) { len = k.length; best = k; }
    });
    return best ? FIX[best] : general;
  }
  function plain(t) {
    return String(t || '')
      .replace(/Possible anomaly:/g, 'Possible issue:')
      .replace(/Cosine similarity to the reference:/g, 'Sound match strength:')
      .replace(/Multiple reference sounds may match; similarity does not confirm the mechanical cause\./g, 'Different issues can sound alike, so a sound match does not confirm the cause.')
      .replace(/Reference sound match; mechanic verification required\. Similarity is not diagnosis probability\./g, 'A known issue sound was matched. Have a mechanic confirm it. Match strength is not the chance of a fault.')
      .replace(/No supported reference match was established\./g, 'No known issue sound was matched.')
      .replace(/Other reference candidates above 60% \(alternatives, not additional confirmed faults\):/g, 'It also sounded similar to (alternatives, not extra confirmed faults):')
      .replace(/No other reference label exceeded 60% in this window\./g, '').trim();
  }
  function num(v) { var n = Number(v); return v === null || v === undefined || v === '' || !isFinite(n) ? null : n; }
  function when(t) {
    var d = new Date(t);
    if (!t || isNaN(d.getTime())) return 'Not recorded';
    return d.toLocaleString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' });
  }
  /* Keep only what the report prints, so nothing else leaves the app. */
  function compact(list) {
    return (list || []).slice(0, MAX).map(function (a) {
      if (a && a.x && !a.anomalies_detected) return a;
      var r = a.analysis_result || {};
      return {
        d: r.capture_started_at || a.created_at || a.processed_at || a.created_date || '',
        i: plain(r.interpretation),
        x: (a.anomalies_detected || []).map(function (o) {
          var p = num(o.signalSimilarity); if (p === null) p = num(o.signal_similarity);
          return { t: o.type || 'Not named', s: num(o.window_start_seconds !== undefined ? o.window_start_seconds : o.timestamp), e: num(o.window_end_seconds !== undefined ? o.window_end_seconds : o.timestamp), p: p, v: o.severity || '' };
        })
      };
    });
  }
  function sections(recs) {
    var out = [];
    recs.forEach(function (r) {
      (r.x && r.x.length ? r.x : [null]).forEach(function (o) {
        var rows = [['Date of check', when(r.d)], ['Result', o ? 'Possible issue heard - mechanic check advised' : (r.i || NO_MATCH)]];
        if (o) rows.push(
          ['Possible issue', o.t],
          ['Heard at', o.s !== null && o.e !== null ? o.s.toFixed(0) + ' to ' + o.e.toFixed(0) + ' seconds into the recording' : 'Not recorded'],
          ['Match strength', o.p !== null ? (o.p * 100).toFixed(0) + '% (how closely the sound matched, not the chance of a fault)' : 'Not available'],
          ['Ask your mechanic to check', fix(o.t)]);
        rows.push(['Next step', o ? 'Show this report to a qualified mechanic before any repair. Do not replace parts based on this recording alone.' : 'If you notice warning lights, unusual sounds or a change in how the vehicle drives, consult a mechanic.']);
        out.push(rows);
      });
    });
    return out;
  }
  function tally(recs) {
    var m = {}, keys = [];
    recs.forEach(function (r) { (r.x || []).forEach(function (o) { if (!m[o.t]) { m[o.t] = 0; keys.push(o.t); } m[o.t]++; }); });
    return keys.map(function (k) { return k + ' - heard ' + m[k] + (m[k] === 1 ? ' time' : ' times'); });
  }

  function pdf(JsPDF, list) {
    var recs = compact(list), secs = sections(recs), doc = new JsPDF(), y = 0;
    function head(sub) {
      doc.setFillColor(25, 25, 25); doc.rect(0, 0, 210, 34, 'F');
      doc.addImage(LOGO, 'JPEG', 12, 4, 26, 26);
      doc.setTextColor(212, 175, 55); doc.setFontSize(18); doc.setFont('helvetica', 'bold'); doc.text('VROOMIE VEHICLE SOUND CHECK', 44, 16);
      doc.setTextColor(200, 200, 200); doc.setFontSize(11); doc.setFont('helvetica', 'italic'); doc.text(sub, 44, 24);
      doc.setTextColor(0, 0, 0); doc.setFont('helvetica', 'normal'); y = 44;
    }
    function room(h) { if (y + h > 270) { doc.addPage(); head('Report continued'); } }
    head('Report for the car owner and mechanic');
    doc.setFontSize(10);
    var intro = doc.splitTextToSize(INTRO, 182); doc.text(intro, 14, y); y += intro.length * 5 + 4;
    var seen = tally(recs);
    if (recs.length > 1) {
      doc.setFont('helvetica', 'bold'); doc.setFontSize(11); doc.text('Issues heard so far (' + recs.length + ' checks)', 14, y); y += 6;
      doc.setFont('helvetica', 'normal'); doc.setFontSize(10);
      (seen.length ? seen : ['No known issue sound was matched in these checks.']).forEach(function (s) { room(6); doc.text('- ' + s, 16, y); y += 5; });
      y += 4;
    }
    secs.forEach(function (rows, n) {
      doc.setFontSize(10);
      var cells = rows.map(function (r) { return doc.splitTextToSize(String(r[1]), 126); });
      var labels = rows.map(function (r) { doc.setFont('helvetica', 'bold'); var l = doc.splitTextToSize(r[0], 44); doc.setFont('helvetica', 'normal'); return l; });
      var high = function (k) { return Math.max(cells[k].length, labels[k].length) * 5 + 5; };
      var total = 8 + rows.reduce(function (s, r, k) { return s + high(k); }, 0);
      room(Math.min(total, 220));
      doc.setFillColor(212, 175, 55); doc.rect(14, y, 182, 8, 'F');
      doc.setFont('helvetica', 'bold'); doc.setFontSize(10); doc.setTextColor(0, 0, 0);
      doc.text(secs.length > 1 ? 'Sound check finding ' + (n + 1) + ' of ' + secs.length : 'Sound check', 17, y + 5.5); y += 8;
      rows.forEach(function (r, k) {
        var h = high(k); room(h);
        doc.setDrawColor(215, 215, 215); doc.setFillColor(248, 246, 238); doc.rect(14, y, 50, h, 'FD'); doc.rect(64, y, 132, h, 'S');
        doc.setFont('helvetica', 'bold'); doc.text(labels[k], 17, y + 6);
        doc.setFont('helvetica', 'normal'); doc.text(cells[k], 67, y + 6); y += h;
      });
      y += 8;
    });
    var pages = doc.getNumberOfPages();
    for (var p = 1; p <= pages; p++) {
      doc.setPage(p); doc.setFontSize(8); doc.setTextColor(90, 90, 90);
      doc.text(FOOT, 12, 282); doc.text('Page ' + p + ' of ' + pages, 12, 287);
    }
    return doc;
  }
  function csv(list) {
    var q = function (v) { return '"' + String(v === null || v === undefined ? '' : v).replace(/"/g, '""') + '"'; };
    var lines = ['Date,Result,Possible Issue,Urgency,Match Strength,Heard From (seconds),Heard To (seconds)'];
    compact(list).forEach(function (r) {
      (r.x && r.x.length ? r.x : [null]).forEach(function (o) {
        lines.push([when(r.d), o ? 'Possible issue heard' : 'No known issue sound', o ? o.t : '', o ? String(o.v).toUpperCase() : '', o && o.p !== null ? (o.p * 100).toFixed(0) + '%' : '', o && o.s !== null ? o.s.toFixed(0) : '', o && o.e !== null ? o.e.toFixed(0) : ''].map(q).join(','));
      });
    });
    return lines.join('\n');
  }
  function native() { return !!(g.Capacitor && g.Capacitor.isNativePlatform && g.Capacitor.isNativePlatform()); }
  function link(list) {
    var json = JSON.stringify(compact(list));
    return SITE + '#r=' + btoa(unescape(encodeURIComponent(json))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  function unlink(hash) {
    var m = /[#&]r=([A-Za-z0-9_-]+)/.exec(hash || '');
    if (!m) return null;
    try { var list = JSON.parse(decodeURIComponent(escape(atob(m[1].replace(/-/g, '+').replace(/_/g, '/'))))); return Array.isArray(list) && list.length ? list.slice(0, MAX) : null; } catch (e) { return null; }
  }
  function saveText(name, text, type) {
    var a = document.createElement('a'), url = URL.createObjectURL(new Blob([text], { type: type }));
    a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 10000);
  }
  /* The Android app cannot save files itself, so it hands the report to the phone's browser. */
  function download(JsPDF, list, name) {
    if (native()) { g.open(link(list), '_blank'); return 'browser'; }
    pdf(JsPDF || (g.jspdf && g.jspdf.jsPDF), list).save(name || 'Vroomie-sound-check-report.pdf');
    return 'file';
  }

  function el(tag, cls, text) { var n = document.createElement(tag); if (cls) n.className = cls; if (text !== undefined) n.textContent = text; return n; }
  function style() {
    if (document.getElementById('vr-report-style')) return;
    var s = el('style'); s.id = 'vr-report-style';
    s.textContent = '.vr-rep{position:fixed;inset:0;z-index:2147483000;background:#0b0b0b;overflow-y:auto;-webkit-overflow-scrolling:touch;font:15px/1.5 system-ui,sans-serif;color:#1a1a1a}'
      + '.vr-rep-bar{position:sticky;top:0;z-index:1;display:flex;gap:8px;flex-wrap:wrap;align-items:center;padding:calc(10px + env(safe-area-inset-top)) 12px 10px;background:#111;border-bottom:1px solid #2a2a2a}'
      + '.vr-rep-btn{min-height:44px;padding:10px 16px;border-radius:10px;border:1px solid #3a3a3a;background:#1c1c1c;color:#f5f5f5;font:600 14px system-ui,sans-serif;cursor:pointer}'
      + '.vr-rep-btn.gold{background:#facc15;border-color:#facc15;color:#111}.vr-rep-btn:focus-visible{outline:2px solid #fff;outline-offset:2px}'
      + '.vr-rep-hint{flex-basis:100%;margin:0;color:#b3b3b3;font-size:12px}'
      + '.vr-sheet{max-width:760px;margin:14px auto 28px;background:#fff;border-radius:12px;overflow:hidden;box-shadow:0 10px 40px rgba(0,0,0,.5)}'
      + '.vr-sheet-wrap{padding:0 12px}'
      + '.vr-sheet-head{display:flex;align-items:center;gap:12px;background:#191919;padding:14px 16px}.vr-sheet-head img{width:64px;height:64px;flex:none}'
      + '.vr-sheet-head h1{margin:0;color:#d4af37;font:800 17px/1.25 system-ui,sans-serif;letter-spacing:.04em}.vr-sheet-head p{margin:2px 0 0;color:#c8c8c8;font-size:13px;font-style:italic}'
      + '.vr-sheet-body{padding:16px}.vr-sheet-body>p{margin:0 0 14px}.vr-sheet-body h2{margin:18px 0 0;padding:8px 12px;background:#d4af37;color:#000;font:700 14px system-ui,sans-serif;border-radius:6px 6px 0 0}'
      + '.vr-sheet-body h3{margin:0 0 6px;font:700 15px system-ui,sans-serif}.vr-sheet-body ul{margin:0 0 6px;padding-left:20px}'
      + '.vr-sheet dl{margin:0;border:1px solid #ddd;border-top:0}.vr-sheet dl div{display:grid;grid-template-columns:minmax(0,36%) minmax(0,1fr);border-top:1px solid #ddd}'
      + '.vr-sheet dt{margin:0;padding:9px 10px;background:#f8f6ee;font-weight:700;overflow-wrap:anywhere}.vr-sheet dd{margin:0;padding:9px 10px;overflow-wrap:anywhere}'
      + '.vr-sheet-foot{margin:18px 0 0;padding-top:10px;border-top:1px solid #ddd;color:#5a5a5a;font-size:12px}';
    document.head.appendChild(s);
  }
  function sheet(list) {
    style();
    var recs = compact(list), secs = sections(recs), root = el('article', 'vr-sheet');
    var head = el('header', 'vr-sheet-head'), img = el('img'), titles = el('div');
    img.src = LOGO; img.alt = 'Vroomie'; img.width = 64; img.height = 64;
    titles.appendChild(el('h1', '', 'VROOMIE VEHICLE SOUND CHECK')); titles.appendChild(el('p', '', 'Report for the car owner and mechanic'));
    head.appendChild(img); head.appendChild(titles); root.appendChild(head);
    var body = el('div', 'vr-sheet-body'); body.appendChild(el('p', '', INTRO));
    if (recs.length > 1) {
      body.appendChild(el('h3', '', 'Issues heard so far (' + recs.length + ' checks)'));
      var ul = el('ul'), seen = tally(recs);
      (seen.length ? seen : ['No known issue sound was matched in these checks.']).forEach(function (s) { ul.appendChild(el('li', '', s)); });
      body.appendChild(ul);
    }
    secs.forEach(function (rows, n) {
      body.appendChild(el('h2', '', secs.length > 1 ? 'Sound check finding ' + (n + 1) + ' of ' + secs.length : 'Sound check'));
      var dl = el('dl');
      rows.forEach(function (r) { var row = el('div'); row.appendChild(el('dt', '', r[0])); row.appendChild(el('dd', '', r[1])); dl.appendChild(row); });
      body.appendChild(dl);
    });
    body.appendChild(el('p', 'vr-sheet-foot', FOOT));
    root.appendChild(body);
    return root;
  }
  function open(list, JsPDF) {
    close();
    var box = el('div', 'vr-rep'), bar = el('div', 'vr-rep-bar'), back = el('button', 'vr-rep-btn', 'Close'), get = el('button', 'vr-rep-btn gold', 'Download PDF'), wrap = el('div', 'vr-sheet-wrap');
    box.id = 'vr-report'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', 'Vroomie sound check report');
    back.type = get.type = 'button'; back.onclick = close; get.onclick = function () { download(JsPDF, list); };
    bar.appendChild(back); bar.appendChild(get);
    if (native()) bar.appendChild(el('p', 'vr-rep-hint', "Download opens this report in your phone's browser, where you can save the PDF."));
    wrap.appendChild(sheet(list)); box.appendChild(bar); box.appendChild(wrap); document.body.appendChild(box); back.focus();
  }
  function close() { var old = document.getElementById('vr-report'); if (old) old.remove(); }
  /* vroomie.in/report.html: shows the report handed over by the app and saves it as a file. */
  function page(mount) {
    var list = unlink(g.location.hash);
    if (!list) { mount.appendChild(el('p', 'vr-page-empty', 'Open a report in the Vroomie app and tap Download PDF to see it here.')); return false; }
    var bar = el('div', 'vr-page-bar'), a = el('button', 'vr-rep-btn gold', 'Download PDF'), b = el('button', 'vr-rep-btn', 'Download spreadsheet (CSV)');
    a.type = b.type = 'button';
    a.onclick = function () { pdf(g.jspdf.jsPDF, list).save(list.length > 1 ? 'Vroomie-sound-check-history.pdf' : 'Vroomie-sound-check-report.pdf'); };
    b.onclick = function () { saveText('Vroomie-sound-checks.csv', csv(list), 'text/csv;charset=utf-8'); };
    bar.appendChild(a); bar.appendChild(b); mount.appendChild(bar); mount.appendChild(sheet(list));
    return true;
  }
  g.vrReport = { open: open, close: close, download: download, pdf: pdf, csv: csv, native: native, link: link, unlink: unlink, compact: compact, sections: sections, page: page, logo: LOGO };
})(typeof window !== 'undefined' ? window : globalThis);
